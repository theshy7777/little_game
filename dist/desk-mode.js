window.createDeskMode = function createDeskMode({office, chime, showToast, home, reducedMotion, musicChanged}) {
  const $ = id => document.getElementById(id);
  const shifts = [
    {name:'第一班 · 正常值班', time:58, goal:95, echoes:0, pace:1},
    {name:'第二班 · 赶周报', time:55, goal:110, echoes:1, pace:1.1},
    {name:'第三班 · 临时抽查', time:52, goal:125, echoes:2, pace:1.22}
  ];
  const bossChair = [5.14,-4.35];
  const level = {
    accent:'#88f4d4', carpet:'#456675', desk:'#d6e8cf',
    start:[-3.16,3.85],
    desks:[[-4.2,2.5],[-5.4,-4.3],[4.1,-3.0],[4.95,0]],
    partitions:[],
    targets:[],
    bosses:[{route:[bossChair]}],
    workday:{cooler:[9.13,4.62]}
  };
  const routes = {
    outbound:[[8.25,-4.35],[8.25,4.25]],
    approach:[[4.1,4.25],[1.15,4.22]],
    'fake-return':[[1.15,2.6]],
    turnback:[[1.15,4.22]],
    return:[[1.15,-4.35],bossChair]
  };
  const bossText = {
    seated:'领导坐在工位上', outbound:'领导起身去接水', water:'领导正在接水',
    approach:'领导朝你走过来了', check:'领导正在看你！', return:'领导回工位了',
    'fake-return':'领导转身要走了', turnback:'领导又回头了！', covered:'同事把领导叫住了'
  };
  const tones = {
    mail:[[660,0,.12],[880,.09,.16]],
    done:[[523,0,.15],[659,.10,.18],[784,.20,.20]],
    step:[[327,0,.13],[261,.11,.18]],
    caught:[[196,0,.2],[131,.16,.23]],
    win:[[523,0,.19],[659,.11,.19],[784,.22,.19],[1047,.33,.27]]
  };
  let session = null, best = 0;
  const scoreKey = 'office-escape-dive-best';
  try { best = Number(localStorage.getItem(scoreKey)) || 0; } catch {}

  const boss = () => session.bosses[0];
  const rules = () => shifts[session.index];
  const nextTask = () => session.tasks.find(task => task.status==='pending');
  const active = () => Boolean(session);
  const caution = () => ['approach','turnback'].includes(boss().phase);
  const canClockOut = () => session.done===session.tasks.length && session.score>=rules().goal;
  const dive = createDeskDive({
    chime,
    onTreasure:() => office.burst(session.player.x,session.player.z,'#82eeda',8)
  });

  const bench = createDeskWork({
    canPlay:task=>session?.phase==='playing' && session.player.working && nextTask()===task,
    onChange:()=>updateHUD(),
    onWrong(task) {
      task.deadline -= 1;
      chime([[205,0,.15]]);
    },
    onStep:step=>chime([[480+step*70,0,.115]]),
    onDone:task=>completeTask(task)
  });

  function hideDeskUI() {
    $('desk-hud').hidden = $('desk-controls').hidden = $('desk-screen').hidden = $('desk-workbench').hidden = true;
    document.body.classList.remove('desk-mode','desk-watched');
  }

  function start(index = session?.index ?? 0) {
    const model = office.build(level,index);
    dive.reset();
    bench.reset();
    session = {
      mode:'desk', phase:'playing', index, elapsed:0, score:0, risk:0, caught:0, done:0, late:0, cover:1,
      trips:[7.3+Math.random()*1.4,21.4+Math.random()*2.2,37.5+Math.random()*2.2], trip:0,
      echoTrips:shifts[index].echoes===2?[2,3]:shifts[index].echoes===1?[Math.random()<.5?2:3]:[],
      shake:0, lastUI:0, closeCalls:0,
      player:{x:level.start[0],z:level.start[1],heading:Math.PI,sitting:true,onPhone:false,working:false},
      bosses:[{x:bossChair[0],z:bossChair[1],heading:0,sitting:true,moved:false,hideCone:true,mode:'patrol',
        phase:'seated', hold:0, routeIndex:0, notice:0, range:4.6,half:.43, doubleBack:false, closeCall:false}],
      tasks:bench.jobsFor(index)
    };
    session.seat = model.seats.find(seat=>Math.hypot(seat.x-session.player.x,seat.z-session.player.z)<.01);
    document.body.classList.remove('home','chased','desk-watched');
    document.body.classList.add('desk-mode');
    $('hud').hidden = $('controls').hidden = true;
    $('desk-hud').hidden = $('desk-controls').hidden = false;
    $('overlay').hidden = $('intro').hidden = $('paused').hidden = $('result').hidden = true;
    $('overlay').classList.remove('centered');
    $('desk-shift').textContent = shifts[index].name;
    updateHUD();
    showToast(index===0?'交五种急件，捞够 '+rules().goal+' 分就能打卡。':'领导的检查变频繁了，记得留一次同事掩护。');
    musicChanged(true);
    chime(tones.mail);
  }

  function leave() {
    dive.reset();
    bench.reset();
    session = null;
    hideDeskUI();
    home();
  }

  function updateHUD() {
    const p = session.player, task = nextTask();
    const goal = rules().goal, total = session.tasks.length;
    const remaining = Math.max(0,Math.ceil(rules().time-session.elapsed));
    $('desk-timer').textContent = '0'+Math.floor(remaining/60)+':'+String(remaining%60).padStart(2,'0');
    $('desk-timer').classList.toggle('urgent',remaining<=10);
    $('desk-done').textContent = session.done+' / '+total+' 任务';
    $('desk-warnings').textContent = '被发现 '+session.caught+' / 2';
    $('desk-task-title').textContent = task ? task.name : session.done===total ? '任务全部完成' : '等领导派任务';
    const more = session.tasks.filter(job=>job.status==='pending').length - 1;
    $('desk-task-meta').textContent = task ? '剩 '+Math.max(0,Math.ceil(task.deadline-session.elapsed))+' 秒'+(more>0?' · 还有 '+more+' 项':'') :
      session.late ? '超时任务 '+session.late+' 项' : session.done===total ? '存够分即可打卡' : '收到任务后按「处理任务」';
    $('desk-task-progress').style.width = (task ? task.step/task.total*100 : session.done===total ? 100 : 0)+'%';
    const checking = boss().phase==='check';
    $('desk-boss-status').textContent = bossText[boss().phase]+(boss().phase==='covered'?' · '+Math.ceil(boss().hold)+' 秒':'');
    $('desk-look').classList.toggle('watched',checking);
    $('desk-look').classList.toggle('caution',caution());
    $('desk-look').classList.toggle('ready-score',session.score>=goal);
    document.body.classList.toggle('desk-watched',checking && session.phase==='playing');
    $('desk-risk').style.width = session.risk*100+'%';
    $('desk-score').textContent = Math.floor(session.score)+' / '+goal;
    $('desk-cover').textContent = session.cover ? '掩护 ×1' : '掩护已用';
    $('desk-cover').disabled = !session.cover || session.phase!=='playing';
    $('desk-cover').classList.toggle('ready',Boolean(session.cover && (checking || caution())));
    $('desk-phone').setAttribute('aria-pressed',String(p.onPhone));
    $('desk-phone-label').textContent = p.onPhone ? '收手机并存分' : '偷玩手机';
    $('desk-work').classList.toggle('active',p.working);
    $('desk-work').hidden = canClockOut();
    $('desk-clockout').hidden = !canClockOut();
    $('desk-screen').hidden = !p.onPhone || session.phase!=='playing';
    $('dive-alert').hidden = !checking && !caution();
    $('dive-cover').hidden = $('dive-alert').hidden || !session.cover;
    $('desk-workbench').hidden = !task || !p.working || session.phase!=='playing';
    if (!$('desk-workbench').hidden) bench.show(task);
  }

  function putPhoneAway() {
    if (!session.player.onPhone) return;
    session.player.onPhone = false;
    const haul = dive.close();
    const b = boss();
    const bonus = b.phase==='check' && session.risk>=.36 && !b.closeCall ? 10 : 0;
    if (bonus) {
      b.closeCall = true;
      session.closeCalls++;
    }
    session.score += haul+bonus;
    if (!haul && !bonus) return false;
    showToast(bonus?'差一点露馅！存入 '+(haul+bonus)+' 分。':'收手机，存入 '+haul+' 分。','good');
    office.burst(session.player.x,session.player.z,'#ffdb76',7);
    chime([[660,0,.12],[905,.08,.19]]);
    return true;
  }

  function togglePhone() {
    if (session?.phase !== 'playing') return;
    const p = session.player;
    if (p.onPhone) putPhoneAway();
    else {
      p.onPhone = true;
      p.working = false;
      dive.open();
    }
    updateHUD();
  }

  function work() {
    if (session?.phase !== 'playing') return;
    if (canClockOut()) {
      putPhoneAway();
      clockOut();
      return;
    }
    const task = nextTask();
    const nearMiss = putPhoneAway();
    session.player.working = Boolean(task);
    if (!task && !nearMiss) showToast('手头没有新任务。');
    updateHUD();
  }

  function callCover() {
    if (session?.phase!=='playing' || !session.cover) return;
    const b = boss();
    if (b.phase!=='check' && !caution()) {
      showToast('等领导走近再请同事掩护。');
      return;
    }
    session.cover--;
    b.resumePhase = b.phase;
    b.resumeHold = b.hold;
    b.phase = 'covered';
    b.hold = 2.6;
    b.mode = 'patrol';
    b.hideCone = true;
    b.heading = Math.PI*.5;
    session.risk = 0;
    showToast('同事：「老板，审批有问题！」','good');
    chime(tones.mail);
    updateHUD();
  }

  function checkTasks() {
    for (const task of session.tasks) {
      if (task.status==='unread' && session.elapsed >= task.at) {
        task.status = 'pending';
        showToast('领导派来任务：'+task.name);
        chime(tones.mail);
      } else if (task.status==='pending' && session.elapsed >= task.deadline) {
        if (task===nextTask()) session.player.working = false;
        task.status = 'late';
        session.late++;
        showToast('「'+task.name+'」超时了。','bad');
      }
    }
  }

  function completeTask(task) {
    task.status = 'done';
    session.player.working = false;
    session.done++;
    office.burst(session.player.x,session.player.z,'#8ff7c6',11);
    showToast('已提交 · '+task.name,'good');
    chime(tones.done);
  }

  function startCheck(secondLook = false) {
    const b = boss();
    b.phase = 'check';
    b.mode = 'chase';
    b.hold = secondLook ? .95 : 1.05+Math.random()*.55;
    b.closeCall = false;
    b.heading = Math.atan2(session.player.x-b.x,session.player.z-b.z);
    b.hideCone = false;
    updateHUD();
  }

  function walkBoss(dt) {
    const b = boss();
    b.moved = false;
    if (b.phase==='seated') {
      if (session.elapsed>=session.trips[session.trip]) {
        session.trip++;
        b.doubleBack = session.echoTrips.includes(session.trip);
        b.sitting = false;
        b.phase = 'outbound';
        b.routeIndex = 0;
        showToast('领导拿着杯子站起来了。');
        chime(tones.step);
      }
      return;
    }
    if (b.phase==='covered') {
      b.hold -= dt;
      if (b.hold>0) return;
      b.phase = b.resumePhase;
      b.hold = b.phase==='check' ? Math.max(.9,b.resumeHold) : b.resumeHold;
      b.mode = b.phase==='check'?'chase':'investigate';
      b.hideCone = false;
      if (b.phase==='check') b.heading = Math.atan2(session.player.x-b.x,session.player.z-b.z);
      showToast('掩护结束，领导又看过来了。','bad');
      chime(tones.step);
      updateHUD();
      return;
    }
    if (b.phase==='water' || b.phase==='check') {
      b.hold -= dt;
      if (b.hold>0) return;
      if (b.phase==='water') b.phase = 'approach';
      else if (b.doubleBack) {
        b.phase = 'fake-return';
        b.doubleBack = false;
      } else b.phase = 'return';
      b.routeIndex = 0;
      b.mode = 'investigate';
      b.hideCone = b.phase!=='approach';
      if (b.phase==='approach') {
        showToast('领导放下杯子，往你这儿看。','bad');
        chime(tones.step);
      }
      return;
    }
    const [x,z] = routes[b.phase][b.routeIndex];
    const dx = x-b.x, dz = z-b.z, distance = Math.hypot(dx,dz);
    const stride = dt*(b.phase==='turnback'?3.15:b.phase==='approach'?4.65:5.5)*rules().pace;
    if (distance>stride) {
      b.heading = Math.atan2(dx,dz);
      b.x += dx/distance*stride;
      b.z += dz/distance*stride;
      b.moved = true;
      return;
    }
    b.x = x;
    b.z = z;
    if (++b.routeIndex<routes[b.phase].length) return;
    if (b.phase==='outbound') {
      b.phase = 'water';
      b.hold = .8+Math.random()*.55;
      b.heading = Math.PI*.43;
    } else if (b.phase==='approach' || b.phase==='turnback') {
      startCheck(b.phase==='turnback');
    } else if (b.phase==='fake-return') {
      b.phase = 'turnback';
      b.routeIndex = 0;
      b.hideCone = false;
      showToast('他又折回来了！先收手机。','bad');
      chime(tones.step);
    } else {
      b.phase = 'seated';
      b.mode = 'patrol';
      b.heading = 0;
      b.sitting = true;
    }
  }

  function checkPhone(dt) {
    const {player} = session;
    const watched = boss().phase==='check';
    if (player.onPhone) dive.update(dt);
    session.risk = Math.max(0,session.risk+dt*(player.onPhone && watched ? 1.95 : -4.5));
    if (session.risk<1) return;
    session.risk = 0;
    session.caught++;
    const lost = dive.close();
    player.onPhone = false;
    session.shake = reducedMotion ? 0 : 1;
    chime(tones.caught,'square');
    showToast(lost?'被盯到了！这趟 '+lost+' 分没存下来。':'「手机先放一下。」','bad');
    if (session.caught>=2) finish(false,'领导把手机收走了','领导一靠近就可以收手机，分数存好后不会再丢。');
    else updateHUD();
  }

  function clockOut() {
    const {bestCombo} = dive.stats();
    finish(true,bestCombo>=6?'潜水冠军，准点打卡！':'打卡成功！','单子交齐，捞到的宝也存好了。');
  }

  function finish(won,title,copy) {
    session.phase = won ? 'win' : 'lose';
    musicChanged();
    dive.close();
    session.player.onPhone = false;
    session.player.working = false;
    const score = Math.floor(session.score);
    if (won) {
      best = Math.max(best,score);
      try { localStorage.setItem(scoreKey,String(best)); } catch {}
      office.burst(session.player.x,session.player.z,'#8ff7c6',23);
      chime(tones.win);
    } else chime(tones.caught);
    updateHUD();
    $('desk-controls').hidden = true;
    $('overlay').hidden = false;
    $('overlay').classList.add('centered');
    $('result').hidden = false;
    $('result-mark').textContent = won ? '★' : '!';
    $('result-floor').textContent = rules().name;
    $('result-title').textContent = title;
    $('result-copy').textContent = copy;
    const stats = dive.stats();
    const details = ['任务 '+session.done+'/'+session.tasks.length,'已存 '+score+' 分','宝箱 '+stats.chests+' 个',
      '最多连捞 '+stats.bestCombo,'被发现 '+session.caught+' 次'];
    if (session.closeCalls) details.push('惊险藏手机 '+session.closeCalls+' 次');
    if (won) details.push('最高 '+best);
    $('result-stats').replaceChildren(...details.map(text=>{
      const item = document.createElement('span');
      item.textContent = text;
      return item;
    }));
    $('again').textContent = won ? session.index<shifts.length-1?'下一班':'从第一班再来' : '重玩本班';
  }

  function tick(dt) {
    session.elapsed += dt;
    session.shake = Math.max(0,session.shake-dt*2.6);
    bench.tick(dt);
    checkTasks();
    walkBoss(dt);
    checkPhone(dt);
    if (session.phase!=='playing') return;
    if (session.elapsed>=rules().time) {
      session.elapsed = rules().time;
      if (canClockOut()) clockOut();
      else if (session.done<session.tasks.length) finish(false,'还有工作没交','急件到手就打开工作台，每单的操作提示在窗口下方。');
      else finish(false,'宝捞到了也要存','收起手机才会把这趟捞到的分存下来。');
    } else if ((session.lastUI+=dt)>=.08) {
      session.lastUI = 0;
      updateHUD();
    }
  }

  function draw(dt,clock) {
    if (!session) return;
    if (session.phase==='playing') tick(dt);
    office.draw(session,dt,clock,(_x,_z,_dx,_dz,length)=>length);
  }

  function pause() {
    if (!session || !['playing','paused'].includes(session.phase)) return;
    const pausing = session.phase==='playing';
    session.phase = pausing ? 'paused' : 'playing';
    musicChanged();
    $('desk-controls').hidden = pausing;
    $('overlay').hidden = !pausing;
    $('overlay').classList.toggle('centered',pausing);
    $('paused').hidden = !pausing;
    updateHUD();
  }

  function pauseIfPlaying() {
    if (session?.phase==='playing') pause();
  }

  function key(event) {
    const {code} = event;
    if (code==='KeyP' || code==='Escape') {
      if (!event.repeat) pause();
      return;
    }
    if (session?.phase!=='playing') return;
    if (session.player.onPhone && dive.key(code)) {
      event.preventDefault();
      return;
    }
    if (session.player.working && !event.repeat && bench.key(code)) {
      event.preventDefault();
      return;
    }
    if (!['Space','KeyE','KeyC'].includes(code)) return;
    event.preventDefault();
    if (event.repeat) return;
    if (code==='Space') togglePhone();
    if (code==='KeyE') work();
    if (code==='KeyC') callCover();
  }

  $('start-desk').onclick = ()=>start(0);
  $('desk-phone').onclick = togglePhone;
  $('desk-work').onclick = work;
  $('desk-clockout').onclick = work;
  $('desk-cover').onclick = callCover;
  $('dive-cover').onclick = callCover;
  function musicState() {
    const phase = boss().phase;
    return {mode:session.phase, trapped:caution() || phase==='check'};
  }

  function again() {
    start(session.phase==='win'?(session.index+1)%shifts.length:session.index);
  }
  return {active,start,again,leave,pause,pauseIfPlaying,key,draw,musicState};
};
