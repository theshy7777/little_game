window.createDeskDive = function createDeskDive({chime, onTreasure}) {
  const $ = id => document.getElementById(id);
  const board = $('dive-board');
  const objects = $('dive-objects');
  const avatar = $('dive-fish');
  const lanes = [...board.querySelectorAll('.dive-lane')];
  const icons = {pearl:'✦', chest:'💎', crab:'🦀'};
  const laneX = lane => (lane+.5)*100/3+'%';
  const randomLane = () => Math.floor(Math.random()*3);
  let run, stats;

  function display(message, tone) {
    if (message) $('dive-message').textContent = message;
    if (tone) $('dive-message').dataset.tone = tone;
    $('dive-loot').textContent = '待存 '+run.haul;
    $('dive-combo').textContent = '连捞 '+run.combo;
  }

  function steer(lane) {
    if (!run || !Number.isInteger(lane) || lane<0 || lane>2) return;
    run.lane = lane;
    avatar.style.left = laneX(lane);
    lanes.forEach((button,i)=>button.classList.toggle('current',i===lane));
  }

  function spawn(type,lane,y) {
    const marker = document.createElement('span');
    marker.className = 'dive-item '+type;
    marker.textContent = icons[type];
    marker.style.left = laneX(lane);
    marker.style.top = y*100+'%';
    objects.append(marker);
    run.items.push({type,lane,y,marker,passed:false});
  }

  function reset() {
    run = null;
    stats = {bestCombo:0, chests:0, dives:0};
    objects.replaceChildren();
  }

  function open() {
    run = {lane:1, haul:0, combo:0, spawnIn:.55, rows:0, items:[], hit:0};
    stats.dives++;
    steer(1);
    board.classList.remove('bump');
    display('点泳道躲螃蟹 · 收手机存分','normal');
    spawn('pearl',stats.dives===1?1:randomLane(),.17);
  }

  function close() {
    const haul = run?.haul || 0;
    run = null;
    objects.replaceChildren();
    return haul;
  }

  function resolve(item) {
    if (item.lane!==run.lane) return;
    if (item.type==='crab') {
      const spilled = Math.ceil(run.haul/2);
      run.haul -= spilled;
      run.combo = 0;
      run.hit = .36;
      board.classList.add('bump');
      display(spilled?'夹掉了 '+spilled+' 分！':'哎，螃蟹夹住了！','bad');
      chime([[192,0,.12]]);
      return;
    }
    run.combo++;
    stats.bestCombo = Math.max(stats.bestCombo,run.combo);
    const chest = item.type==='chest';
    if (chest) stats.chests++;
    const gain = (chest?24:9)+Math.min(12,(run.combo-1)*3);
    run.haul += gain;
    display((chest?'宝箱':'珍珠')+' +'+gain,'good');
    chime([[440+Math.min(run.combo,10)*29,0,.13],[570+Math.min(run.combo,10)*32,.07,.13]]);
    if (chest) onTreasure();
  }

  function update(dt) {
    if (!run) return;
    run.spawnIn -= dt;
    run.hit = Math.max(0,run.hit-dt);
    if (!run.hit) board.classList.remove('bump');
    if (run.spawnIn<=0) {
      run.rows++;
      const lane = randomLane();
      const chest = run.rows%4===0;
      spawn(chest?'chest':'pearl',lane,.02);
      if (run.rows>1) spawn('crab',(lane+1+Math.floor(Math.random()*2))%3,.02);
      run.spawnIn += .82;
    }
    const speed = .59 + Math.min(8,run.combo)*.013;
    for (let i=run.items.length-1; i>=0; i--) {
      const item = run.items[i];
      item.y += dt*speed;
      item.marker.style.top = item.y*100+'%';
      if (!item.passed && item.y>=.79) {
        item.passed = true;
        if (item.lane===run.lane) {
          resolve(item);
          item.marker.remove();
          run.items.splice(i,1);
        }
      } else if (item.y>1.13) {
        item.marker.remove();
        run.items.splice(i,1);
      }
    }
  }

  function key(code) {
    if (!run) return false;
    const lanes = ['Digit1','Digit2','Digit3'];
    if (lanes.includes(code)) steer(lanes.indexOf(code));
    else if (code==='KeyA' || code==='ArrowLeft') steer(Math.max(0,run.lane-1));
    else if (code==='KeyD' || code==='ArrowRight') steer(Math.min(2,run.lane+1));
    else return false;
    return true;
  }

  lanes.forEach((button,index)=>button.onclick = ()=>steer(index));
  return {reset,open,close,update,key,stats:()=>({...stats})};
};
