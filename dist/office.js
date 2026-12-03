window.createOffice = function createOffice(container) {
  const T = window.THREE;
  const renderer = new T.WebGLRenderer({antialias:true, powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.55));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.outputColorSpace = T.SRGBColorSpace;
  container.append(renderer.domElement);
  const scene = new T.Scene();
  scene.background = new T.Color('#17132e');
  scene.add(new T.HemisphereLight('#f2ebff', '#4c386a', 2));
  const sun = new T.DirectionalLight('#ffdfb8', 2.3);
  sun.position.set(-9, 19, 9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, {left:-15, right:15, top:15, bottom:-15, near:1, far:40});
  sun.shadow.normalBias = .029;
  scene.add(sun);
  const fill = new T.DirectionalLight('#9c9cff', 1.15);
  fill.position.set(9, 7, -10);
  scene.add(fill);

  const camera = new T.OrthographicCamera(-15, 15, 15, -15, .1, 100);
  const bound = {x:10.2, z:10.8};
  const matCache = new Map();
  const geometryCache = new Map();
  const tagCache = new Map();
  const sparkGeometry = new T.OctahedronGeometry(.12);
  let world, model, sparks = [];
  let cameraShift = 0;

  function material(color, luminous = false) {
    const key = color + '/' + luminous;
    if (!matCache.has(key)) {
      matCache.set(key, luminous ? new T.MeshBasicMaterial({color}) : new T.MeshStandardMaterial({color, roughness:.76}));
    }
    return matCache.get(key);
  }

  function solid(parent, shape, sizes, color, x, y, z, light = false) {
    const key = shape + sizes.join(',');
    if (!geometryCache.has(key)) geometryCache.set(key, new T[shape](...sizes));
    const mesh = new T.Mesh(geometryCache.get(key), material(color, light));
    mesh.position.set(x, y, z);
    mesh.castShadow = !light && y > .1;
    mesh.receiveShadow = !light;
    parent.add(mesh);
    return mesh;
  }

  function box(parent, w, h, d, color, x, y, z, light) {
    return solid(parent, 'BoxGeometry', [w,h,d], color, x, y, z, light);
  }

  function cylinder(parent, r, h, color, x, y, z) {
    return solid(parent, 'CylinderGeometry', [r,r,h,12], color, x, y, z);
  }

  function circle(parent, inner, outer, color, opacity, x, z, y = .018) {
    const key = 'ring' + inner + ',' + outer;
    if (!geometryCache.has(key)) geometryCache.set(key, new T.RingGeometry(inner, outer, 36));
    const ring = new T.Mesh(geometryCache.get(key), new T.MeshBasicMaterial({
      color, opacity, transparent:true, depthWrite:false, side:T.DoubleSide
    }));
    ring.position.set(x, y, z);
    ring.rotation.x = -Math.PI / 2;
    parent.add(ring);
    return ring;
  }

  function tag(text, color, width) {
    const key = [text,color,width].join('/');
    if (!tagCache.has(key)) {
      const canvas = document.createElement('canvas');
      canvas.width = 384;
      canvas.height = 112;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#241a37';
      ctx.beginPath();
      ctx.roundRect(16, 10, 352, 92, 25);
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.font = '800 58px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = color;
      ctx.fillText(text, 192, 57, 318);
      const texture = new T.CanvasTexture(canvas);
      texture.colorSpace = T.SRGBColorSpace;
      tagCache.set(key, new T.SpriteMaterial({map:texture, depthWrite:false, depthTest:false}));
    }
    const sprite = new T.Sprite(tagCache.get(key));
    sprite.scale.set(width, width * 112 / 384, 1);
    sprite.renderOrder = 6;
    return sprite;
  }

  function plant(x, z) {
    cylinder(world, .35, .49, '#e99491', x, .24, z);
    for (let i = 0; i < 5; i++) {
      const angle = i * Math.PI * .4;
      const leaf = solid(world, 'OctahedronGeometry', [.39], i % 2 ? '#6be6b0' : '#3fbf98',
        x + Math.sin(angle)*.25, .76, z + Math.cos(angle)*.25);
      leaf.scale.set(.55, 1.5, .85);
      leaf.rotation.z = -Math.sin(angle)*.85;
      leaf.rotation.x = Math.cos(angle)*.85;
    }
  }

  function desk(x, z, palette, seats, blockers) {
    box(world, 4.15, .78, 1.75, '#555078', x, .39, z);
    box(world, 4.32, .14, 1.85, palette, x, .82, z);
    box(world, 4.13, .54, .12, '#9291c7', x, 1.13, z);
    blockers.push({x, z, w:4.32, d:1.85});
    for (const side of [-1,1]) {
      for (const offset of [-1.04,1.04]) {
        const sx = x + offset;
        const seatZ = z + side * 1.35;
        box(world, .63, .37, .07, '#322f55', sx, 1.14, z+side*.43);
        box(world, .54, .27, .016, side === 1 ? '#7de0ee' : '#d2baff', sx, 1.15, z+side*.476, true);
        box(world, .1, .13, .13, '#403659', sx, .95, z+side*.43);
        box(world, .45, .018, .16, '#62537b', sx, .902, z+side*.71);
        cylinder(world, .26, .1, '#504578', sx, .43, seatZ);
        cylinder(world, .055, .37, '#483d67', sx, .2, seatZ);
        box(world, .44, .35, .095, '#61548b', sx, .61, seatZ + side*.18);
        const ring = circle(world, .36, .48, '#75e8ff', .68, sx, seatZ);
        seats.push({x:sx, z:seatZ, facing:side === 1 ? Math.PI : 0, ring});
      }
    }
  }

  function person(x, z, isBoss, variant = 0) {
    const avatar = new T.Group();
    avatar.position.set(x, 0, z);
    world.add(avatar);
    const shirt = isBoss ? ['#ef7394','#ef975e','#ac7ee5'][variant % 3] : '#ffe075';
    const skin = ['#efbd91','#dba077','#bf846e'][variant % 3];
    box(avatar, .67, .64, .45, shirt, 0, .84, 0);
    box(avatar, .31, .2, .062, isBoss ? '#ffe6e3' : '#ff9e58', 0, .99, .239);
    solid(avatar, 'BoxGeometry', [.51,.5,.49], skin, 0, 1.41, 0);
    box(avatar, .54, .18, .52, '#3d2b4f', 0, 1.64, -.033);
    for (const dx of [-.13,.13]) box(avatar,.045,.08,.023,'#3d284a',dx,1.45,.252);
    if (!isBoss) box(avatar, .53, .46, .23, '#f7a252', 0, .87, -.29);
    const legs = [], arms = [];
    for (const side of [-1,1]) {
      const leg = new T.Group();
      leg.position.set(side*.17, .5, 0);
      avatar.add(leg);
      box(leg,.23,.37,.23,'#4f3c6d',0,-.175,0);
      box(leg,.25,.15,.36,'#2e2545',0,-.37,.07);
      legs.push(leg);
      const arm = new T.Group();
      arm.position.set(side*.42, 1.02, 0);
      avatar.add(arm);
      box(arm,.18,.36,.20,shirt,0,-.13,0);
      box(arm,.16,.16,.17,skin,0,-.36,0);
      arms.push(arm);
    }
    const mark = tag(isBoss ? '!' : '你', isBoss ? '#ff8aa5' : '#ffdf76', isBoss ? 1.12 : 1.35);
    mark.visible = !isBoss;
    world.add(mark);
    const ring = circle(world,.39,.48,isBoss ? '#ff829b' : '#ffe283',.85,x,z,.031);
    const chaseTag = mark.material;
    const investigateTag = isBoss ? tag('?','#ffd7a2',1.12).material : null;
    const seatedTag = isBoss ? tag('领导','#ffd3b6',1.18).material : null;
    let heldPhone;
    if (!isBoss) {
      heldPhone = new T.Group();
      heldPhone.position.set(.13,1.15,.46);
      box(heldPhone,.28,.37,.055,'#423063',0,0,0);
      box(heldPhone,.22,.31,.015,'#bf9cff',0,0,.031,true);
      heldPhone.rotation.x = .56;
      heldPhone.visible = false;
      avatar.add(heldPhone);
    }
    return {avatar, legs, arms, mark, ring, chaseTag, investigateTag, seatedTag, heldPhone};
  }

  function item(kind, [x,z]) {
    const object = new T.Group();
    object.position.set(x, 0, z);
    world.add(object);
    const art = new T.Group();
    object.add(art);
    const color = kind === 'screen' ? '#ffabbe' : '#ffdc70';
    const pulse = circle(object,.39,.69,color,.78,0,0,.027);
    const progress = circle(object,.75,.85,'#8ff9c7',0,0,0,.034);
    const title = tag(OFFICE_TARGETS[kind].label, color, kind === 'coffee' || kind === 'badge' ? 1.65 : 2.05);
    title.position.y = kind === 'printer' || kind === 'screen' ? 1.97 : 1.65;
    object.add(title);
    if (kind === 'coffee') {
      cylinder(art,.23,.38,'#ffeece',0,.66,0);
      cylinder(art,.244,.055,'#fff4e8',0,.87,0);
      cylinder(art,.184,.012,'#86604d',0,.904,0);
      solid(art,'TorusGeometry',[.122,.039,6,12],'#fff0ce',.23,.67,0);
    } else if (kind === 'badge') {
      box(art,.65,.87,.12,'#ffe183',0,.72,0);
      box(art,.34,.24,.018,'#7c68b4',0,.78,.069);
      box(art,.32,.05,.018,'#8e6c99',0,.53,.069);
    } else {
      box(art,1.05,.52,.69,'#49406a',0,.26,0);
      box(art,.83,.58,kind === 'printer' ? .65 : .15,'#ccc0f2',0,.79,0);
      box(art,.71,.30,.019,kind === 'printer' ? '#79e6cc' : '#ff9bb4',0,.88,kind === 'printer' ? .335 : .085,true);
      if (kind === 'printer') box(art,.52,.035,.41,'#fff1d9',0,.62,.43);
    }
    return {object, art, pulse, progress, title};
  }

  function sight() {
    const steps = 32;
    const positions = new Float32Array((steps + 2) * 3);
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position',new T.BufferAttribute(positions,3));
    const indices = [];
    for (let i = 1; i <= steps; i++) indices.push(0,i,i+1);
    geometry.setIndex(indices);
    const mesh = new T.Mesh(geometry,new T.MeshBasicMaterial({color:'#ffcd78',transparent:true,opacity:.20,side:T.DoubleSide,depthWrite:false}));
    mesh.position.y = .021;
    mesh.frustumCulled = false;
    world.add(mesh);
    return {mesh, positions, steps};
  }

  function elevator(x,z) {
    const g = new T.Group();
    g.position.set(x,0,z);
    world.add(g);
    box(g,2.8,.16,1.26,'#634f84',0,.07,0);
    box(g,2.85,2.74,.21,'#b2a1d6',0,1.37,-.61);
    const left = box(g,1.11,2.03,.14,'#9284b6',-.56,1.08,-.42);
    const right = box(g,1.11,2.03,.14,'#9284b6',.56,1.08,-.42);
    box(g,2.9,.22,.42,'#c1bae6',0,2.58,-.46);
    const light = box(g,1.18,.16,.10,'#ff99aa',0,2.4,-.21,true);
    const glow = circle(g,.63,.9,'#8ff9c7',0,0,.35);
    const closed = tag('电梯关闭','#e2c4ed',2.43);
    const open = tag('快去打卡','#8ff9c7',2.43);
    closed.position.set(0,3.06,-.5);
    open.position.copy(closed.position);
    g.add(closed,open);
    return {left,right,light,glow,closed,open};
  }

  function waterCooler([x,z]) {
    box(world,.83,1.03,.75,'#d8e5ea',x,.51,z);
    box(world,.55,.39,.055,'#586381',x,.67,z+.395);
    box(world,.21,.072,.13,'#ff9d9a',x,.80,z+.428,true);
    cylinder(world,.31,.51,'#8edcfc',x,1.34,z);
    cylinder(world,.12,.13,'#b6f8ff',x,1.07,z);
    const title = tag('饮水机','#a1f5e8',2.0);
    title.position.set(x,2.38,z);
    world.add(title);
  }

  function build(level, floorIndex) {
    if (world) {
      scene.remove(world);
      const shared = new Set(matCache.values());
      world.traverse(child => {
        if (child.isMesh && !shared.has(child.material)) child.material.dispose();
      });
      for (const person of model.bosses) person.sight.mesh.geometry.dispose();
    }
    world = new T.Group();
    scene.add(world);
    sparks = [];
    const seats = [], blockers = [];
    box(world,21.1,.47,22.5,'#3c3159',0,-.51,0);
    box(world,20.9,.15,22.28,level.carpet,0,-.11,0);
    box(world,21.15,.035,22.54,level.accent,0,-.33,0);
    for (let x = -9; x <= 9; x += 2) {
      for (let z = -10; z <= 10; z += 2) {
        if ((x + z + 23) % 4 === 0) box(world,1.96,.01,1.96, new T.Color(level.carpet).lerp(new T.Color('#beb0e4'),.086).getHex(),x,-.03,z);
      }
    }
    box(world,21.05,2.16,.24,'#a79ed0',0,1.04,-11.12);
    for (let x = -8.4; x <= 8.5; x += 4.2) {
      box(world,3.87,1.14,.07,'#453a70',x,1.24,-10.95);
      box(world,3.69,.92,.02,'#7c86c4',x,1.26,-10.90,true);
      box(world,.055,.92,.035,'#a8b8ea',x,1.26,-10.87,true);
      box(world,3.70,.046,.07,'#cecae9',x,.74,-10.84);
    }
    for (const side of [-1,1]) {
      box(world,.23,.81,22.21,'#8c80b3',side*10.48,.36,0);
      box(world,.26,.06,22.21,'#bcacd8',side*10.48,.78,0);
      plant(side*9.89,10.64);
      plant(side*9.89,-10.6);
    }
    for (const [x,z] of level.desks) desk(x,z,level.desk,seats,blockers);
    for (const [x,z,w,d] of level.partitions) {
      blockers.push({x,z,w,d});
      box(world,w,1.34,d,'#b68db7',x,.67,z);
      box(world,w+.04,.075,d+.04,'#e1afd0',x,1.37,z);
    }
    let gate = null;
    if (level.workday) {
      waterCooler(level.workday.cooler);
      const title = tag('你的工位','#9effdf',2.35);
      title.position.set(level.start[0],.24,level.start[1]+1.4);
      world.add(title);
      const label = tag('领导工位','#ffd3b6',2.35);
      label.position.set(level.bosses[0].route[0][0],.45,level.bosses[0].route[0][1]-1.42);
      world.add(label);
    } else {
      circle(world,.65,1.05,level.accent,.44,...level.start);
      gate = elevator(...level.exit);
    }
    const player = person(...level.start,false);
    const aim = solid(world,'ConeGeometry',[.19,.32,3],'#ffe283',0,.04,0,true);
    aim.rotation.order = 'YXZ';
    aim.rotation.x = Math.PI/2;
    const bosses = level.bosses.map((boss,i) => ({...person(...boss.route[0],true,floorIndex+i),sight:sight()}));
    const targets = level.targets.map(target => item(target.kind,target.at));
    const phone = new T.Group();
    const phoneSound = circle(phone,.78,1,'#f7b7ff',.8,0,0,.055);
    box(phone,.36,.18,.61,'#7754ac',0,.31,0);
    box(phone,.26,.025,.46,'#ffb9f4',0,.418,0,true);
    const call = tag('来电！','#fcbffa',2.1);
    call.position.y = 1.6;
    phone.add(call);
    phone.visible = false;
    world.add(phone);
    model = {seats, blockers, gate, player, bosses, targets, phone, phoneSound, aim};
    return model;
  }

  function burst(x,z,color,count = 11) {
    for (let i = 0; i < count; i++) {
      const angle = i * Math.PI * 2 / count;
      const mat = new T.MeshBasicMaterial({color,transparent:true});
      const mesh = new T.Mesh(sparkGeometry,mat);
      mesh.position.set(x,.48,z);
      world.add(mesh);
      sparks.push({mesh,material:mat,x:Math.cos(angle)*(1.1+i%3*.45),z:Math.sin(angle)*(1.1+i%3*.45),y:2+(i%4)*.38, life:.55+i%4*.035});
    }
  }

  function pose(modelActor, actor, clock) {
    const sitting = actor.hidden || actor.sitting;
    modelActor.avatar.position.set(actor.x, sitting ? .37 : 0, actor.z);
    modelActor.avatar.rotation.y = actor.heading;
    modelActor.avatar.scale.y = sitting ? .64 : 1;
    modelActor.mark.position.set(actor.x,2.17,actor.z-.02);
    modelActor.ring.position.set(actor.x,.031,actor.z);
    const swing = actor.moved && !sitting ? Math.sin(clock * (actor.running ? 20 : 13)) * .55 : 0;
    for (let i = 0; i < 2; i++) {
      modelActor.legs[i].rotation.x = sitting ? -1.15 : swing * (i ? 1 : -1);
      modelActor.arms[i].rotation.x = actor.onPhone ? -1.05 :
        actor.working ? -.75+Math.sin(clock*16+i*Math.PI)*.32 :
        sitting ? -.55 : swing * (i ? -.65 : .65);
    }
    if (modelActor.heldPhone) modelActor.heldPhone.visible = Boolean(actor.onPhone);
  }

  function draw(state, dt, clock, castRay) {
    if (!model) return;
    const {player,bosses,seats,targets,gate,phone,phoneSound,aim} = model;
    pose(player,state.player,clock);
    player.mark.visible = !state.player.hidden;
    player.ring.material.opacity = state.player.hidden ? .38 : .95;
    const p = state.player;
    aim.visible = !p.hidden && !p.sitting;
    aim.position.set(p.x+Math.sin(p.heading)*.73,.055,p.z+Math.cos(p.heading)*.73);
    aim.rotation.y = p.heading;
    for (const seat of seats) {
      seat.ring.material.opacity = seat === state.seat ? 1 : .62;
      seat.ring.material.color.set(seat === state.seat ? '#dcffff' : '#75e8ff');
    }
    for (let i = 0; i < bosses.length; i++) {
      const b = state.bosses[i], actor = bosses[i];
      pose(actor,b,clock);
      actor.mark.visible = b.mode === 'chase' || b.mode === 'investigate' || b.notice > .12 || b.sitting;
      actor.mark.material = b.sitting ? actor.seatedTag : b.mode === 'chase' ? actor.chaseTag : actor.investigateTag;
      const color = b.mode === 'chase' ? '#ff6485' : b.mode === 'investigate' ? '#f6a9fa' : '#ffcf78';
      actor.ring.material.color.set(color);
      const {mesh,positions,steps} = actor.sight;
      mesh.visible = !b.hideCone;
      if (!mesh.visible) continue;
      mesh.material.color.set(color);
      mesh.material.opacity = b.mode === 'chase' ? .36 : .23;
      positions[0] = b.x;
      positions[2] = b.z;
      for (let n = 0; n <= steps; n++) {
        const angle = b.heading + b.half * (n / steps * 2 - 1);
        const dx = Math.sin(angle), dz = Math.cos(angle);
        const reach = castRay(b.x,b.z,dx,dz,b.range);
        positions[(n+1)*3] = b.x + dx*reach;
        positions[(n+1)*3+2] = b.z + dz*reach;
      }
      mesh.geometry.attributes.position.needsUpdate = true;
    }
    for (let i = 0; i < targets.length; i++) {
      const object = targets[i], task = state.tasks[i];
      object.object.visible = !task.done || OFFICE_TARGETS[task.kind].duration > 0;
      object.title.visible = !task.done;
      object.art.position.y = OFFICE_TARGETS[task.kind].duration > 0 ? 0 : Math.sin(clock*4+i)*.13;
      object.art.rotation.y = OFFICE_TARGETS[task.kind].duration > 0 ? 0 : Math.sin(clock*2+i)*.4;
      object.pulse.material.opacity = task.done ? .25 : .73 + Math.sin(clock*4+i)*.2;
      object.pulse.material.color.set(task.done ? '#8ff9c7' : task.locked ? '#a999bf' : '#ffd97a');
      object.progress.material.opacity = task.progress > 0 && !task.done ? .9 : 0;
      object.progress.scale.setScalar(.75 + .36 * task.progress);
    }
    if (gate) {
      const opened = state.open;
      gate.closed.visible = !opened;
      gate.open.visible = opened;
      const door = opened ? 1.11 : .56;
      gate.right.position.x += (door-gate.right.position.x)*Math.min(1,dt*10);
      gate.left.position.x = -gate.right.position.x;
      gate.light.material = material(opened ? '#8ff9c7' : '#ff99aa',true);
      gate.glow.material.opacity = opened ? .76 + Math.sin(clock*6)*.22 : 0;
      gate.glow.scale.setScalar(1 + Math.sin(clock*5)*.14);
    }
    phone.visible = Boolean(state.call);
    if (state.call) {
      const call = state.call;
      phone.position.set(call.x,call.flight > 0 ? Math.sin(call.flight*Math.PI)*2.1 : 0,call.z);
      phoneSound.visible = call.flight <= 0;
      phoneSound.scale.setScalar(1 + (clock*2.6%1)*2.6);
      phoneSound.material.opacity = .7 * (1 - clock*2.6%1);
    }
    for (let i = sparks.length-1; i >= 0; i--) {
      const s = sparks[i];
      s.life -= dt;
      if (s.life <= 0) {
        world.remove(s.mesh);
        s.material.dispose();
        sparks.splice(i,1);
        continue;
      }
      s.y -= dt*7.5;
      s.mesh.position.x += s.x*dt;
      s.mesh.position.z += s.z*dt;
      s.mesh.position.y = Math.max(.1,s.mesh.position.y + s.y*dt);
      s.mesh.rotation.y += dt*7;
      s.material.opacity = Math.min(1,s.life*4);
    }
    const aspect = innerWidth / innerHeight;
    const shift = state.mode === 'home' && innerWidth > 700 ? -Math.min(8.1,(aspect-1)*7.3+3) : 0;
    cameraShift += (shift-cameraShift)*Math.min(1,dt*6);
    const shake = state.shake * .21;
    const deskPortrait = state.mode==='desk' && aspect<.82;
    const centerZ = deskPortrait ? (innerHeight<740 ? 3.2 : 1.7) : .35;
    const zoom = deskPortrait && innerHeight<740 ? .84 : 1;
    if (camera.zoom!==zoom) {
      camera.zoom = zoom;
      camera.updateProjectionMatrix();
    }
    camera.position.set(cameraShift+Math.sin(clock*83)*shake,30,14.65+centerZ+Math.sin(clock*51)*shake);
    camera.lookAt(cameraShift,0,centerZ);
    renderer.render(scene,camera);
  }

  function resize() {
    const w = innerWidth, h = innerHeight, aspect = w/h;
    const span = Math.max(aspect < .8 ? 35 : 30,23/aspect);
    camera.left = -span*aspect/2;
    camera.right = span*aspect/2;
    camera.top = span/2;
    camera.bottom = -span/2;
    camera.updateProjectionMatrix();
    renderer.setSize(w,h);
  }
  addEventListener('resize',resize);
  resize();
  return {bound,build,draw,burst};
};
