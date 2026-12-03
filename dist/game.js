(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  let office;
  try {
    office = createOffice($('game'));
  } catch (error) {
    $('load-error').hidden = false;
    console.error(error);
    return;
  }
  const levels = OFFICE_LEVELS;
  const kinds = OFFICE_TARGETS;
  const music = window.createOfficeMusic?.($('soundtrack'));
  const input = {x:0, z:0, joy:null, sprint:null, keys:new Set()};
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const distance = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
  const clamp = (n,lo,hi) => Math.max(lo,Math.min(hi,n));
  const point = ([x,z]) => ({x,z});
  const bearing = (a,b) => Math.atan2(b.x-a.x,b.z-a.z);
  const turn = (a,b) => Math.atan2(Math.sin(b-a),Math.cos(b-a));
  const storageKey = 'office-escape-1800';
  let save = {floor:0, best:0, sound:true};
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey));
    if (stored && Number.isInteger(stored.floor) && levels[stored.floor]) {
      save = {floor:stored.floor, best:Number(stored.best)||0, sound:stored.sound===true};
    }
  } catch {}

  let state, level, model, grid, audio, goalNodes, toastTimer = 0;
  let viewClock = 0;

  function persist() {
    try { localStorage.setItem(storageKey,JSON.stringify(save)); } catch {}
  }

  function chime(notes, type = 'triangle') {
    if (!save.sound) return;
    try {
      audio ||= new (window.AudioContext || window.webkitAudioContext)();
      audio.resume().catch(() => {});
      const now = audio.currentTime;
      notes.forEach(([frequency,delay,length]) => {
        const oscillator = audio.createOscillator(), volume = audio.createGain();
        const start = now + delay;
        oscillator.type = type;
        oscillator.frequency.value = frequency;
        volume.gain.setValueAtTime(.001,start);
        volume.gain.exponentialRampToValueAtTime(.09,start+.025);
        volume.gain.exponentialRampToValueAtTime(.001,start+length);
        oscillator.connect(volume);
        volume.connect(audio.destination);
        oscillator.start(start);
        oscillator.stop(start+length);
      });
    } catch {}
  }

  const sounds = {
    pickup: [[494,0,.13],[659,.065,.16],[784,.13,.20]],
    escape: [[440,0,.13],[660,.09,.21]],
    phone: [[705,0,.12],[540,.13,.12],[705,.34,.12],[540,.47,.12]],
    alarm: [[196,0,.22],[155,.19,.23]],
    hit: [[155,0,.22],[102,.14,.26]],
    win: [[494,0,.22],[659,.11,.22],[784,.22,.22],[988,.33,.32]]
  };

  function showToast(message, tone = '') {
    const element = $('toast');
    element.textContent = message;
    element.className = 'toast visible ' + tone;
    toastTimer = 2.35;
  }

  function clearInput() {
    input.keys.clear();
    input.joy = input.sprint = null;
    input.x = input.z = 0;
    $('stick').style.transform = '';
  }

  function init(index, mode) {
    music?.reset();
    level = levels[index];
    model = office.build(level,index);
    grid = createGrid();
    state = {
      mode, index, timer:level.time, freeze:0, grace:0, shake:0, stamina:100, recovery:0,
      calls:2, call:null, excuse:1, alert:0, seat:null, open:false, escapes:0, score:0,
      trapped:false, quiet:0, lastTick:0, exitHint:0,
      player:{...point(level.start), heading:Math.PI, moved:false, running:false, hidden:false},
      tasks:level.targets.map(({at,kind})=>({...point(at),kind,done:false,progress:0,locked:kind==='printer'})),
      bosses:level.bosses.map(({route,speed,name}) => ({
        ...point(route[0]), route:route.map(point), speed, name, mode:'patrol', target:1,
        heading:bearing(point(route[0]),point(route[1])), moved:false, running:false,
        range:index === 0 ? 5.5 : 6.05, half:.54, notice:0, memory:0, search:0,
        last:null, path:[], repath:0, goal:null, distraction:0
      }))
    };
    clearInput();
    $('hud').hidden = $('controls').hidden = mode === 'home';
    $('overlay').hidden = mode === 'playing';
    $('overlay').classList.remove('centered');
    $('intro').hidden = mode !== 'home';
    $('result').hidden = $('paused').hidden = true;
    document.body.classList.toggle('home',mode === 'home');
    document.body.classList.remove('chased');
    $('toast').className = 'toast';
    $('floor').textContent = level.floor + ' · ' + level.name;
    $('goal-slots').replaceChildren();
    goalNodes = state.tasks.map(task => {
      const slot = document.createElement('span');
      slot.className = 'goal-slot';
      slot.textContent = kinds[task.kind].icon;
      slot.setAttribute('aria-label',kinds[task.kind].label);
      $('goal-slots').append(slot);
      return slot;
    });
    $('continue').hidden = save.floor === 0;
    $('continue').textContent = '继续 ' + levels[save.floor].floor + ' · ' + levels[save.floor].name;
    updateHUD();
    if (mode === 'playing') showToast(level.intro);
  }

  function canStand(x,z,radius = .28) {
    if (Math.abs(x) > office.bound.x || Math.abs(z) > office.bound.z) return false;
    return model.blockers.every(b => Math.abs(x-b.x) >= b.w/2+radius || Math.abs(z-b.z) >= b.d/2+radius);
  }

  function move(actor,dx,dz) {
    const {x,z} = actor;
    if (canStand(actor.x+dx,actor.z)) actor.x += dx;
    if (canStand(actor.x,actor.z+dz)) actor.z += dz;
    actor.moved = Math.hypot(actor.x-x,actor.z-z)> .002;
  }

  function castRay(x,z,dx,dz,length,pad = 0) {
    let limit = length;
    if (dx > 0) limit = Math.min(limit,(office.bound.x-x)/dx);
    if (dx < 0) limit = Math.min(limit,(-office.bound.x-x)/dx);
    if (dz > 0) limit = Math.min(limit,(office.bound.z-z)/dz);
    if (dz < 0) limit = Math.min(limit,(-office.bound.z-z)/dz);
    for (const box of model.blockers) {
      const left = box.x-box.w/2-pad, right = box.x+box.w/2+pad;
      const top = box.z-box.d/2-pad, bottom = box.z+box.d/2+pad;
      if ((!dx && (x<=left || x>=right)) || (!dz && (z<=top || z>=bottom))) continue;
      const enterX = dx ? Math.min((left-x)/dx,(right-x)/dx) : -Infinity;
      const exitX = dx ? Math.max((left-x)/dx,(right-x)/dx) : Infinity;
      const enterZ = dz ? Math.min((top-z)/dz,(bottom-z)/dz) : -Infinity;
      const exitZ = dz ? Math.max((top-z)/dz,(bottom-z)/dz) : Infinity;
      const enter = Math.max(enterX,enterZ,0);
      if (enter < Math.min(exitX,exitZ,limit)) limit = enter;
    }
    return Math.max(0,limit);
  }

  function direct(a,b,pad) {
    const d = distance(a,b);
    return d < .015 || castRay(a.x,a.z,(b.x-a.x)/d,(b.z-a.z)/d,d,pad) >= d-.001;
  }

  function createGrid() {
    const spacing = .55, cols = 37, rows = 39, minX = -9.9, minZ = -10.45;
    const cells = Array.from({length:cols*rows},(_,i)=>({x:minX+i%cols*spacing,z:minZ+Math.floor(i/cols)*spacing}));
    const open = cells.map(({x,z})=>canStand(x,z,.31));
    function closest(p) {
      const col = clamp(Math.round((p.x-minX)/spacing),0,cols-1);
      const row = clamp(Math.round((p.z-minZ)/spacing),0,rows-1);
      let best = -1, bestDistance = Infinity;
      for (let z = Math.max(0,row-2); z <= Math.min(rows-1,row+2); z++) {
        for (let x = Math.max(0,col-2); x <= Math.min(cols-1,col+2); x++) {
          const i = z*cols+x, d = distance(p,cells[i]);
          if (open[i] && d < bestDistance && direct(p,cells[i],.27)) {
            best = i;
            bestDistance = d;
          }
        }
      }
      return best;
    }
    return {cells,open,cols,rows,closest};
  }

  function route(a,b) {
    if (direct(a,b,.30)) return [b];
    const {cells,open,cols,rows,closest} = grid;
    const start = closest(a), finish = closest(b);
    if (start < 0 || finish < 0) return [];
    const previous = new Int16Array(cells.length).fill(-1);
    const cost = new Float32Array(cells.length).fill(Infinity);
    const closed = new Uint8Array(cells.length);
    const search = [start];
    cost[start] = 0;
    while (search.length) {
      let bestIndex = 0, bestScore = Infinity;
      for (let i = 0; i < search.length; i++) {
        const id = search[i], score = cost[id]+distance(cells[id],cells[finish]);
        if (score < bestScore) { bestScore = score; bestIndex = i; }
      }
      const id = search.splice(bestIndex,1)[0];
      if (id === finish) {
        const path = [b];
        for (let i = id; i !== start; i = previous[i]) path.unshift(cells[i]);
        path.unshift(cells[start]);
        return path;
      }
      closed[id] = 1;
      const col = id%cols, row = Math.floor(id/cols);
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          if ((!dx && !dz) || col+dx<0 || col+dx>=cols || row+dz<0 || row+dz>=rows) continue;
          const next = id + dz*cols + dx;
          if (!open[next] || closed[next] || (dx && dz && (!open[id+dx] || !open[id+dz*cols]))) continue;
          const candidate = cost[id] + distance(cells[id],cells[next]);
          if (candidate+.001 >= cost[next]) continue;
          if (!Number.isFinite(cost[next])) search.push(next);
          cost[next] = candidate;
          previous[next] = id;
        }
      }
    }
    return [];
  }

  function steer(boss,goal,speed,dt) {
    boss.repath -= dt;
    if (!boss.goal || distance(boss.goal,goal)>.9 || boss.repath <= 0) {
      boss.path = route(boss,goal);
      boss.goal = {...goal};
      boss.repath = .38;
    }
    while (boss.path.length > 1 && (distance(boss,boss.path[0])<.06 || direct(boss,boss.path[1],.29))) boss.path.shift();
    const next = boss.path[0] || goal;
    const angle = bearing(boss,next);
    const diff = turn(boss.heading,angle);
    boss.heading += clamp(diff,-dt*6.4,dt*6.4);
    const length = Math.min(distance(boss,next),speed*dt);
    if (Math.abs(diff) < 1.15) move(boss,Math.sin(angle)*length,Math.cos(angle)*length);
  }

  function investigate(boss,at,duration = 3.45) {
    boss.mode = 'investigate';
    boss.last = {x:at.x,z:at.z};
    boss.search = duration;
    boss.repath = 0;
  }

  function hear(at, radius, phone = false) {
    for (const boss of state.bosses) {
      if (distance(boss,at) > radius) continue;
      if (!phone && (boss.mode === 'chase' || boss.distraction > 0)) continue;
      if (phone) {
        boss.distraction = 3.45;
        boss.notice = 0;
        boss.memory = 0;
      }
      investigate(boss,at,phone ? 4.1 : 2.5);
    }
  }

  function walk(dt) {
    const player = state.player;
    player.moved = player.running = false;
    if (player.hidden) {
      state.stamina = Math.min(100,state.stamina+dt*36);
      return;
    }
    const down = (...keys) => keys.some(key => input.keys.has(key));
    let x = input.x + Number(down('KeyD','ArrowRight')) - Number(down('KeyA','ArrowLeft'));
    let z = input.z + Number(down('KeyS','ArrowDown')) - Number(down('KeyW','ArrowUp'));
    const length = Math.hypot(x,z);
    if (length > 1) { x /= length; z /= length; }
    const wantsSprint = input.sprint !== null || down('ShiftLeft','ShiftRight');
    state.recovery = Math.max(0,state.recovery-dt);
    player.running = wantsSprint && length>.10 && state.stamina>1 && !state.recovery;
    if (player.running) {
      state.stamina = Math.max(0,state.stamina-35*dt);
      if (state.stamina <= 1) state.recovery = .65;
    } else {
      state.stamina = Math.min(100,state.stamina+(wantsSprint ? 12 : 26)*dt);
    }
    if (length > .07) {
      player.heading = Math.atan2(x,z);
      const speed = player.running ? 7.55 : 4.4;
      move(player,x*speed*dt,z*speed*dt);
    }
    state.quiet -= dt;
    if (player.running && player.moved && state.quiet <= 0) {
      hear(player,4.1);
      state.quiet = .48;
      office.burst(player.x,player.z,'#ffe38a',2);
    }
    state.seat = model.seats.find(seat=>distance(seat,player)<=.48) || null;
  }

  function hide() {
    if (state.mode !== 'playing' || state.freeze > 0) return;
    const p = state.player;
    if (p.hidden) {
      p.hidden = false;
      showToast('起身，继续走。');
    } else {
      const seat = state.seat;
      if (!seat) {
        showToast('站进椅子下的蓝圈才能躲。');
        return;
      }
      Object.assign(p,{x:seat.x,z:seat.z,heading:seat.facing,hidden:true});
      showToast('已坐下。嘘，假装在写周报。','good');
      chime([[368,0,.14],[315,.08,.14]]);
    }
    updateHUD();
  }

  function throwPhone() {
    if (state.mode !== 'playing' || state.freeze>0) return;
    if (!state.calls) { showToast('假电话用完了。'); return; }
    if (state.call) { showToast('等这个电话响完再扔。'); return; }
    const p = state.player, dx = Math.sin(p.heading), dz = Math.cos(p.heading);
    const reach = castRay(p.x,p.z,dx,dz,5.25,.12);
    if (reach < .92) { showToast('前面有东西挡着，换个方向。'); return; }
    state.calls--;
    state.call = {x:p.x,z:p.z,fromX:p.x,fromZ:p.z,toX:p.x+dx*(reach-.3),toZ:p.z+dz*(reach-.3),flight:1,time:2.65};
    showToast('假电话扔出去了。','good');
    updateHUD();
  }

  function advanceCall(dt) {
    const call = state.call;
    if (!call) return;
    if (call.flight > 0) {
      call.flight = Math.max(0,call.flight-dt*3.2);
      call.x = call.toX+(call.fromX-call.toX)*call.flight;
      call.z = call.toZ+(call.fromZ-call.toZ)*call.flight;
      if (!call.flight) {
        hear(call,13,true);
        office.burst(call.x,call.z,'#f7b7ff',11);
        chime(sounds.phone);
      }
    } else if ((call.time -= dt) <= 0) {
      state.call = null;
    }
  }

  function bossTick(b,dt) {
    const p = state.player;
    b.moved = false;
    const d = distance(b,p);
    b.distraction = Math.max(0,b.distraction-dt);
    const wide = b.mode === 'chase' ? 1.08 : .54;
    b.range = (state.index ? 6.05 : 5.5) + (b.mode === 'chase' ? 1.1 : 0);
    b.half = wide;
    const clear = !p.hidden && state.grace<=0 && d < b.range && direct(b,p,0);
    const sees = clear && (d < 1.35 || Math.abs(turn(b.heading,bearing(b,p))) < wide);
    if (sees && b.distraction < 2.2) {
      b.notice = Math.min(1,b.notice+dt*(b.distraction>0 ? 1 : 1.72));
      b.memory = 1.36;
      if (b.mode !== 'investigate') b.last = {x:p.x,z:p.z};
      if (b.notice >= 1 && b.mode !== 'chase') {
        b.mode = 'chase';
        b.last = {x:p.x,z:p.z};
        b.repath = 0;
        if (!state.trapped) {
          state.trapped = true;
          showToast(b.name + '：「等一下，有个事！」','bad');
          chime(sounds.alarm,'square');
          state.shake = reducedMotion ? 0 : .65;
        }
      }
    } else {
      b.memory = Math.max(0,b.memory-dt);
      b.notice = Math.max(0,b.notice-dt*1.1);
    }
    b.running = b.mode === 'chase';
    if (b.running) {
      if (!b.memory || (p.hidden && distance(b,b.last)<.55)) investigate(b,b.last || b);
      else steer(b,b.last,b.speed+1.65,dt);
    } else if (b.mode === 'investigate') {
      b.search -= dt;
      if (b.search <= 0) {
        b.mode = 'patrol';
        b.repath = 0;
      } else if (distance(b,b.last)>.33) {
        steer(b,b.last,b.speed+1.1,dt);
      } else {
        b.heading += dt*2.25;
      }
    } else if (sees && b.notice > .10) {
      b.heading += clamp(turn(b.heading,bearing(b,p)),-dt*3.4,dt*3.4);
    } else {
      if (distance(b,b.route[b.target])<.31) {
        b.target = (b.target+1)%b.route.length;
        b.repath = 0;
      }
      steer(b,b.route[b.target],b.speed,dt);
    }
    return b.mode === 'chase' && !p.hidden && state.grace<=0 && distance(b,p)<.64;
  }

  function caught() {
    if (!state.excuse) {
      finish(false,'领导截住了你','试试先扔假电话，再从另一条路绕过去。');
      return;
    }
    state.excuse = 0;
    state.freeze = 1.1;
    state.timer = Math.max(1,state.timer-7);
    state.trapped = false;
    state.alert = 0;
    state.shake = reducedMotion ? 0 : 1;
    state.call = null;
    for (const b of state.bosses) {
      Object.assign(b,{x:b.route[0].x,z:b.route[0].z,heading:bearing(b.route[0],b.route[1]),moved:false,running:false,notice:0,memory:0,mode:'patrol',target:1,repath:0,distraction:0});
    }
    clearInput();
    chime(sounds.hit,'sawtooth');
    showToast('「我去接个电话！」借口用完，扣 7 秒。','bad');
    updateHUD();
  }

  function completeTask(task) {
    task.done = true;
    task.progress = 1;
    state.score += 125;
    office.burst(task.x,task.z,'#ffda63');
    chime(sounds.pickup);
    const completed = state.tasks.filter(t=>t.done).length;
    if (task.kind === 'badge') {
      for (const other of state.tasks) other.locked = false;
      showToast('工牌到手。靠近打印机停一下就能复印。','good');
    } else if (task.kind === 'screen') {
      hear(task,7.8);
      showToast('会议屏已静音。脚步声过来了！','good');
      chime([[330,0,.13],[250,.12,.14]],'square');
    } else {
      showToast(kinds[task.kind].label + '完成 · ' + completed + '/' + state.tasks.length,'good');
    }
    if (task.kind === 'coffee') state.stamina = Math.min(100,state.stamina+32);
    if (completed === state.tasks.length) {
      state.open = true;
      office.burst(...level.exit,'#8ff9c7',19);
      showToast('电梯开了！去绿色打卡区！','good');
      chime(sounds.win);
    }
    updateHUD();
  }

  function tasksTick(dt) {
    const p = state.player;
    for (const task of state.tasks) {
      if (task.done) continue;
      if (p.hidden || distance(p,task) > .96) {
        task.progress = Math.max(0,task.progress-dt*2);
        continue;
      }
      if (task.locked) {
        if (state.exitHint <= 0) {
          showToast('打印机需要工牌。');
          state.exitHint = 2.6;
        }
        continue;
      }
      const time = kinds[task.kind].duration;
      task.progress = time === 0 ? 1 : task.progress + dt/time;
      if (task.progress >= 1) completeTask(task);
    }
    if (distance(p,point(level.exit)) < 1.16) {
      if (state.open) finish(true);
      else if (state.exitHint <= 0) {
        showToast('任务做完，电梯才会开。');
        state.exitHint = 2.4;
      }
    }
  }

  function tick(dt) {
    state.shake = Math.max(0,state.shake-dt*2.2);
    if (state.freeze > 0) {
      state.freeze -= dt;
      state.player.moved = false;
      if (state.freeze <= 0) {
        Object.assign(state.player,{...point(level.start),heading:Math.PI,hidden:false,moved:false});
        state.seat = null;
        state.grace = 1.55;
        state.stamina = 100;
        showToast('回到入口了，已完成的任务还在。');
      }
      return;
    }
    state.timer = Math.max(0,state.timer-dt);
    state.grace = Math.max(0,state.grace-dt);
    state.exitHint -= dt;
    if (state.timer === 0) {
      finish(false,'电梯下班了','可以重玩本层。用假电话腾出路线，少绕一点路。');
      return;
    }
    walk(dt);
    advanceCall(dt);
    for (const b of state.bosses) {
      if (bossTick(b,dt)) {
        caught();
        return;
      }
    }
    const chased = state.bosses.some(b=>b.mode==='chase');
    if (!chased && state.trapped) {
      state.escapes++;
      state.score += 120;
      state.timer = Math.min(level.time,state.timer+3);
      office.burst(state.player.x,state.player.z,'#8ff9c7',12);
      showToast('漂亮脱身！奖励 3 秒。','good');
      chime(sounds.escape);
    }
    state.trapped = chased;
    state.alert = chased ? 1 : Math.max(...state.bosses.map(b=>b.notice));
    tasksTick(dt);
    if ((state.lastTick += dt) >= .08) {
      state.lastTick = 0;
      updateHUD();
    }
  }

  function objective() {
    if (state.open) return '进电梯，打卡下班';
    if (state.index === 0) return '带走三杯咖啡';
    if (state.index === 1) return state.tasks[0].done ? '复印两份下班申请' : '先拿工牌';
    return '静音三台会议屏';
  }

  function updateHUD() {
    const p = state.player, bosses = state.bosses;
    const seconds = Math.ceil(state.timer);
    $('timer').textContent = '0'+Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
    $('timer').classList.toggle('urgent',seconds<=12);
    $('excuse').textContent = '借口 ×'+state.excuse;
    $('objective').textContent = objective();
    for (let i = 0; i < goalNodes.length; i++) {
      const task = state.tasks[i];
      goalNodes[i].classList.toggle('done',task.done);
      goalNodes[i].setAttribute('aria-label',kinds[task.kind].label+(task.done?'已完成':'未完成'));
    }
    document.body.classList.toggle('chased',state.mode==='playing' && state.trapped);
    $('alert-label').textContent = p.hidden ? '正在装忙' : state.trapped ? '正在被追！' : state.alert>.10
      ? '领导快看到你了' : bosses.some(b=>b.mode==='investigate') ? '领导在查动静' : '保持低调';
    $('alert-fill').style.width = state.alert*100+'%';
    $('stamina-fill').style.width = state.stamina+'%';
    $('hide').classList.toggle('ready',Boolean(state.seat));
    $('hide-label').textContent = p.hidden ? '离开工位' : '躲工位';
    $('hide-hint').textContent = p.hidden ? '起身' : state.seat ? '可以躲' : '蓝圈内';
    $('phone-count').textContent = '×'+state.calls;
    $('phone').setAttribute('aria-disabled',String(!state.calls || Boolean(state.call)));
  }

  function finish(won,title,copy) {
    updateHUD();
    state.mode = won ? 'win' : 'lose';
    updateMusic();
    clearInput();
    document.body.classList.remove('chased');
    const final = state.index === levels.length-1;
    const seconds = Math.ceil(state.timer);
    const score = state.score+seconds*12+state.excuse*180;
    if (won) {
      save.best = Math.max(save.best,score);
      save.floor = final ? 0 : state.index+1;
      persist();
      chime(sounds.win);
      office.burst(state.player.x,state.player.z,'#8ff9c7',23);
    } else chime(sounds.hit);
    $('overlay').hidden = false;
    $('overlay').classList.add('centered');
    $('result').hidden = false;
    $('result-mark').textContent = won ? (final ? '★' : '✓') : '!';
    $('result-floor').textContent = level.floor+' · '+level.name;
    $('result-title').textContent = title || (final ? '准点下班，三层全通！' : '打卡成功！');
    $('result-copy').textContent = copy || (final ? '领导还在找人。你已经出了大楼。' : '电梯上行，下一层有新的任务。');
    const stats = won ? ['剩余 '+seconds+' 秒','脱身 '+state.escapes+' 次','得分 '+score,'最高 '+save.best] : ['任务 '+state.tasks.filter(t=>t.done).length+'/3','脱身 '+state.escapes+' 次'];
    $('result-stats').replaceChildren(...stats.map(text => {
      const item = document.createElement('span');
      item.textContent = text;
      return item;
    }));
    $('again').textContent = won ? (final ? '再挑战一轮' : '上楼，下一关') : '重玩这一层';
  }

  function togglePause() {
    if (state.mode !== 'playing' && state.mode !== 'paused') return;
    const pausing = state.mode === 'playing';
    clearInput();
    state.mode = pausing ? 'paused' : 'playing';
    updateMusic();
    $('overlay').hidden = !pausing;
    $('overlay').classList.toggle('centered',pausing);
    $('paused').hidden = !pausing;
  }

  function start(index) {
    save.floor = index;
    persist();
    init(index,'playing');
    updateMusic();
    chime(sounds.escape);
  }

  function updateMusic(dt = 0) {
    if (!music) return;
    const {mode, trapped} = deskMode.active() ? deskMode.musicState() : state;
    music.update(mode, trapped, save.sound, dt);
  }

  function syncSound() {
    $('sound').setAttribute('aria-pressed',String(save.sound));
    $('sound').setAttribute('aria-label',save.sound ? '关闭声音' : '开启声音');
  }

  const deskMode = createDeskMode({
    office, chime, showToast, reducedMotion,
    musicChanged(restart) {
      if (restart) music?.reset();
      updateMusic();
    },
    home:() => init(0,'home')
  });
  $('start').onclick = () => start(0);
  $('continue').onclick = () => start(save.floor);
  $('pause').onclick = $('resume').onclick = () => deskMode.active() ? deskMode.pause() : togglePause();
  $('restart').onclick = () => deskMode.active() ? deskMode.start() : start(state.index);
  $('back').onclick = $('pause-home').onclick = () => deskMode.active() ? deskMode.leave() : init(0,'home');
  $('again').onclick = () => {
    if (deskMode.active()) deskMode.again();
    else start(state.mode==='win' ? (state.index+1)%levels.length : state.index);
  };
  $('hide').onclick = hide;
  $('phone').onclick = throwPhone;
  $('sound').onclick = () => {
    save.sound = !save.sound;
    persist();
    syncSound();
    updateMusic();
    chime(sounds.pickup);
  };
  syncSound();

  const handled = new Set(['Space','KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftLeft','ShiftRight','KeyE','Escape','KeyP']);
  addEventListener('keydown',event => {
    if (deskMode.active()) return deskMode.key(event);
    if (!handled.has(event.code)) return;
    if (event.code==='Escape' || event.code==='KeyP') {
      if (!event.repeat) togglePause();
      return;
    }
    if (state.mode !== 'playing') return;
    event.preventDefault();
    input.keys.add(event.code);
    if (event.repeat) return;
    if (event.code==='Space') hide();
    if (event.code==='KeyE') throwPhone();
  });
  addEventListener('keyup',event=>input.keys.delete(event.code));
  function pauseIfPlaying() {
    if (deskMode.active()) deskMode.pauseIfPlaying();
    else if (state.mode==='playing') togglePause();
  }
  addEventListener('blur',pauseIfPlaying);
  document.addEventListener('visibilitychange',()=> {
    if (document.hidden) pauseIfPlaying();
    updateMusic();
  });

  const joystick = $('joystick'), sprint = $('sprint');
  let joyX = 0, joyY = 0;
  function moveStick(event) {
    if (event.pointerId !== input.joy) return;
    const dx = event.clientX-joyX, dy = event.clientY-joyY;
    const radius = joystick.clientWidth*.34;
    const size = Math.max(radius,Math.hypot(dx,dy));
    input.x = dx/size;
    input.z = dy/size;
    $('stick').style.transform = 'translate('+input.x*radius+'px,'+input.z*radius+'px)';
  }
  joystick.onpointerdown = event => {
    if (state.mode!=='playing' || input.joy!==null) return;
    event.preventDefault();
    const rect = joystick.getBoundingClientRect();
    joyX = rect.left+rect.width/2;
    joyY = rect.top+rect.height/2;
    input.joy = event.pointerId;
    joystick.setPointerCapture(event.pointerId);
    moveStick(event);
  };
  joystick.onpointermove = moveStick;
  sprint.onpointerdown = event => {
    if (state.mode!=='playing' || input.sprint!==null) return;
    event.preventDefault();
    input.sprint = event.pointerId;
    sprint.setPointerCapture(event.pointerId);
  };
  for (const event of ['pointerup','pointercancel','lostpointercapture']) {
    joystick.addEventListener(event,e=>{
      if (e.pointerId!==input.joy) return;
      input.joy = null;
      input.x = input.z = 0;
      $('stick').style.transform = '';
    });
    sprint.addEventListener(event,e=>{ if (e.pointerId===input.sprint) input.sprint = null; });
  }

  init(0,'home');
  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = clamp((now-last)/1000,0,.05);
    last = now;
    viewClock += dt;
    if (toastTimer > 0 && (toastTimer -= dt) <= 0) $('toast').classList.remove('visible');
    if (deskMode.active()) {
      deskMode.draw(dt,viewClock);
      updateMusic(dt);
      return;
    }
    if (state.mode==='playing') tick(dt);
    updateMusic(dt);
    if (state.mode==='home') state.bosses[0].heading = -1.4+Math.sin(viewClock*.8)*.42;
    office.draw(state,dt,viewClock,castRay);
  }
  requestAnimationFrame(frame);
})();
