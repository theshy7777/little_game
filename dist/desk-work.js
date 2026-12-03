window.createDeskWork = function createDeskWork({canPlay, onChange, onWrong, onStep, onDone}) {
  const $ = id => document.getElementById(id);
  const pane = $('desk-work-content');
  const note = $('desk-card-note');
  const ink = ['●','▲','■'];
  const inkNames = ['圆章','三角章','方章'];
  const connectors = ['✉ 邮件','▤ 表格','◆ 合同','★ 归档'];
  const glyphs = [['未','末'],['日','曰'],['土','士'],['木','本'],['田','由'],['千','干']];
  const meetingNames = ['对需求','排排期','看样稿','核预算','发纪要','回客户'];
  const N = 1, E = 2, S = 4, W = 8;
  const pipeGlyphs = {[N+S]:'┃',[E+W]:'━',[N+E]:'┗',[E+S]:'┏',[S+W]:'┓',[W+N]:'┛'};
  const rotate = mask => ((mask << 1) & 15) | (mask >> 3);
  const random = max => Math.floor(Math.random()*max);
  let shown, actions, cooldown;

  function shuffle(items) {
    const result = [...items];
    for (let i=result.length-1; i>0; i--) {
      const j = random(i+1);
      [result[i],result[j]] = [result[j],result[i]];
    }
    return result;
  }

  function getNetwork(tiles) {
    const live = new Set();
    if (!(tiles[0] & W)) return live;
    const queue = [0];
    live.add(0);
    for (const id of queue) {
      const x = id%2, y = Math.floor(id/2);
      for (const [dx,dy,out,inlet] of [[0,-1,N,S],[1,0,E,W],[0,1,S,N],[-1,0,W,E]]) {
        const col = x+dx, row = y+dy, next = row*2+col;
        if (col<0 || col>1 || row<0 || row>1 || live.has(next)) continue;
        if ((tiles[id]&out) && (tiles[next]&inlet)) {
          live.add(next);
          queue.push(next);
        }
      }
    }
    return live;
  }

  function powered(tiles) {
    return Boolean((tiles[3]&E) && getNetwork(tiles).has(3));
  }

  function panelText(text, css) {
    const element = document.createElement('span');
    element.textContent = text;
    if (css) element.className = css;
    return element;
  }

  function row(css) {
    const elt = document.createElement('div');
    elt.className = css;
    pane.append(elt);
    return elt;
  }

  function addButton(parent,label,description,callback,css = '', disabled = false) {
    const button = document.createElement('button');
    const index = actions.length;
    button.type = 'button';
    button.textContent = label;
    button.className = css;
    button.setAttribute('aria-label',description);
    button.dataset.key = String(index+1);
    button.disabled = disabled;
    const invoke = () => {
      if (!disabled && !cooldown && canPlay(shown)) callback();
    };
    actions.push(invoke);
    button.onclick = invoke;
    parent.append(button);
  }

  const minigames = {
    spot: {
      name:'纪要里有错字', hint:'找出唯一不同的字，连续找两次',
      make() {
        return {total:2, rounds:shuffle(glyphs).slice(0,2).map(pair=>({pair, odd:random(6)}))};
      },
      draw(task) {
        const grid = row('desk-job-grid thirds spot');
        const {pair,odd} = task.rounds[task.step];
        for (let i=0; i<6; i++) {
          const glyph = pair[Number(i===odd)];
          addButton(grid,glyph,'第 '+(i+1)+' 格 '+glyph,
            () => i===odd ? advance(task) : wrong(task,'这格是对的'));
        }
      }
    },
    wire: {
      name:'工单接错线了', hint:'先点左端，再接右边同名的端口',
      make() {
        const pool = shuffle(connectors).slice(0,3);
        const right = shuffle(pool);
        if (right.every((p,i)=>p===pool[i])) right.push(right.shift());
        return {total:3, left:pool, right, done:[], selected:null};
      },
      draw(task) {
        const grid = row('desk-job-grid wire');
        for (const side of ['left','right']) {
          task[side].forEach((port,i)=>{
            const done = task.done.includes(port), selected = side==='left'&&task.selected===port;
            addButton(grid,(done?'✓ ':'')+port,(side==='left'?'左端 ':'右端 ')+port,()=>{
              if (side==='left') {
                task.selected = port;
                render(task,'已选 '+port+'，接右端');
              } else if (!task.selected) {
                note.textContent = '先选一个左端口';
              } else if (task.selected===port) {
                task.done.push(port);
                task.selected = null;
                advance(task);
              } else {
                wrong(task,'两个端口不匹配');
              }
            },'port '+(done?'done':selected?'next':''),done);
            const button = grid.lastElementChild;
            button.style.gridColumn = side==='left'?1:2;
            button.style.gridRow = i+1;
          });
        }
      }
    },
    pipe: {
      name:'打印机卡纸了', hint:'点一下转动纸路，把左上入口连到右下出口',
      make() {
        const solution = random(2) ? [E+W,S+W,N+E,N+E] : [S+W,N+W,N+E,E+W];
        const tiles = solution.map((mask,i)=>{
          for (let turns=0, count=i===0?1+random(3):random(4); turns<count; turns++) mask=rotate(mask);
          return mask;
        });
        if (powered(tiles)) tiles[0] = rotate(tiles[0]);
        return {total:3, tiles};
      },
      draw(task) {
        const board = row('desk-pipe');
        board.append(panelText('进','pipe-in'));
        const live = getNetwork(task.tiles);
        task.tiles.forEach((mask,i)=>{
          addButton(board,pipeGlyphs[mask],'转动 '+['左上','右上','左下','右下'][i]+' 纸路',()=>{
            task.tiles[i] = rotate(mask);
            const connected = powered(task.tiles);
            task.step = connected ? task.total : Math.min(task.total-1,getNetwork(task.tiles).size);
            if (connected) onDone(task);
            else render(task);
            onChange();
          },'pipe-tile pipe-'+i+(live.has(i)?' powered':''));
        });
        board.append(panelText('出','pipe-out'));
      }
    },
    agenda: {
      name:'会议撞车了', hint:'按时间从早到晚点选会议',
      make() {
        const entries = shuffle(meetingNames).slice(0,4).map((name,i)=>({
          name, mins:9*60+i*33+random(20)
        }));
        const order = shuffle(entries);
        if (order.every((e,i)=>e===entries[i])) order.unshift(order.pop());
        return {total:4, entries:order, sorted:entries};
      },
      draw(task) {
        const grid = row('desk-job-grid agenda');
        task.entries.forEach(entry=>{
          const time = String(Math.floor(entry.mins/60)).padStart(2,'0')+':'+String(entry.mins%60).padStart(2,'0');
          const done = task.sorted.indexOf(entry)<task.step;
          addButton(grid,(done?'✓ ':time+' · ')+entry.name,time+' '+entry.name,
            ()=> entry===task.sorted[task.step] ? advance(task) : wrong(task,'还有一场更早的'),
            done?'done':'',done);
        });
      }
    },
    stamp: {
      name:'审核章还没盖', hint:'按从左往右的顺序盖章',
      make() {
        return {total:4, order:Array.from({length:4},()=>random(ink.length))};
      },
      draw(task) {
        const seq = row('desk-stamps');
        task.order.forEach((stamp,i)=>{
          const mark = panelText(ink[stamp],'stamp-'+stamp+(i<task.step?' done':i===task.step?' next':''));
          mark.setAttribute('aria-label',inkNames[stamp]);
          seq.append(mark);
        });
        const grid = row('desk-job-grid thirds stamps');
        ink.forEach((symbol,i)=>addButton(grid,symbol,inkNames[i],
          ()=>i===task.order[task.step] ? advance(task) : wrong(task,'章盖错了'),'stamp-'+i));
      }
    }
  };

  function jobsFor(shift) {
    const types = shuffle(Object.keys(minigames));
    const easierFirst = types.findIndex(type=>['spot','stamp'].includes(type));
    [types[0],types[easierFirst]] = [types[easierFirst],types[0]];
    return types.map((type,i)=>{
      const game = minigames[type], at = [1.05,8.1,16.5,25.5,35][i];
      const limit = type==='pipe' ? 15 : [11,13,14,13,15][i];
      return {type,name:game.name,at,deadline:at+limit-shift,step:0,status:'unread',...game.make()};
    });
  }

  function render(task,message) {
    shown = task;
    actions = [];
    pane.replaceChildren();
    $('desk-card-title').textContent = task.name;
    $('desk-card-step').textContent = task.step+' / '+task.total;
    note.classList.remove('bad');
    note.textContent = message || minigames[task.type].hint;
    minigames[task.type].draw(task);
  }

  function advance(task) {
    cooldown = .06;
    if (++task.step===task.total) onDone(task);
    else {
      onStep(task.step);
      render(task);
    }
    onChange();
  }

  function wrong(task,message) {
    cooldown = .19;
    note.textContent = message+' · 剩余时间 −1 秒';
    note.classList.add('bad');
    onWrong(task);
    onChange();
  }

  function key(code) {
    if (!/^Digit[1-6]$/.test(code)) return false;
    const index = Number(code.slice(5))-1;
    if (!actions[index]) return false;
    actions[index]();
    return true;
  }

  function reset() { shown = null; actions = []; cooldown = 0; }
  reset();
  return { jobsFor, reset, key, tick:dt=>{cooldown=Math.max(0,cooldown-dt);}, show:task=>{if(task!==shown) render(task);} };
};
