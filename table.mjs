import { decorateWord } from './shiritori.mjs?v=ng-shiritori';

export const cast = [
  ['コン','fox','#d68958','#5d8bc6','#bf6259','#94646d'],
  ['モチ','rabbit','#efe2c4','#db9954','#d8a293','#876084'],
  ['クマ','bear','#b98159','#d16a65','#bb675d','#7d6793'],
  ['ハチ','cat','#e5b369','#c7635b','#be765a','#94646d'],
  ['パン','panda','#f0e5d6','#718bc0','#333041','#746489'],
  ['ポチ','dog','#dfaa77','#658d70','#815545','#7d6793'],
  ['ペン','penguin','#515d7b','#6d84ae','#e9a657','#876084'],
  ['ケロ','frog','#90ac67','#ba795d','#b9cb70','#94646d'],
  ['ハリ','hedgehog','#d5ab84','#816f9e','#8b6251','#7d6793'],
  ['ウパ','axolotl','#eab1bd','#5b9193','#c77c9d','#876084']
];

const profileById = new Map(cast.map(profile => [profile[1], profile]));
export function avatarProfile(id) {
  return profileById.get(id) ?? profileById.get('cat');
}

export async function createTable(stage) {
  const T = await import('https://cdn.jsdelivr.net/npm/three@0.172.0/build/three.module.js');
  const canvas = stage.querySelector('canvas');
  const nameplates = stage.querySelector('.table-names');
  const stampLayer = stage.querySelector('.table-stamps');
  const wordCard = stage.querySelector('.table-word');
  const wordRule = stage.querySelector('.table-word-rule');
  const wordAwards = stage.querySelector('.table-word-points');
  const note = stage.querySelector('.table-note');
  const meter = stage.querySelector('.table-meter');
  const perfectBadge = stage.querySelector('.table-perfect');
  const gauge = meter.querySelector('canvas');
  const gaugeText = meter.querySelector('span');
  const gaugePen = gauge.getContext('2d');
  const renderer = new T.WebGLRenderer({canvas, antialias:true});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  const scene = new T.Scene();
  scene.background = new T.Color('#555477');
  const camera = new T.PerspectiveCamera(42, 1, .1, 45);
  scene.add(new T.HemisphereLight('#fff0d8', '#596488', 2.15));
  const lamp = new T.DirectionalLight('#ffe0a9', 2.35);
  lamp.position.set(-4, 7, 4);
  scene.add(lamp);

  const materials = new Map();
  function mat(color) {
    if (!materials.has(color)) materials.set(color, new T.MeshStandardMaterial({ color, roughness: .79 }));
    return materials.get(color);
  }
  const ball = new T.SphereGeometry(1, 24, 16);
  const cube = new T.BoxGeometry(1, 1, 1);
  const glints = mat('#fff2df');
  const ink = mat('#201c32');
  function piece(parent, geo, material, x, y, z, sx=1, sy=1, sz=1) {
    const shape = new T.Mesh(geo, material);
    shape.position.set(x,y,z);
    shape.scale.set(sx,sy,sz);
    parent.add(shape);
    return shape;
  }
  function box(parent, material, x,y,z, sx,sy,sz) {
    return piece(parent,cube,material,x,y,z,sx,sy,sz);
  }
  function oval(parent, material, x,y,z, sx,sy,sz) {
    return piece(parent,ball,material,x,y,z,sx,sy,sz);
  }
  function disc(parent, material, radius, depth, x,y,z) {
    return piece(parent,new T.CylinderGeometry(radius,radius,depth,64),material,x,y,z);
  }
  box(scene,mat('#82738a'),0,-.11,0,26,.2,26);
  disc(scene,mat('#5e5273'),3.8,.018,0,.01,0);
  disc(scene,mat('#6a5d81'),3.52,.025,0,.015,0);
  box(scene,mat('#514f73'),0,3,-4.2,22,6,.2);
  box(scene,mat('#373955'),0,.25,-4.06,22,.17,.13);
  const windowFrame=mat('#a87e77');
  const night=new T.MeshBasicMaterial({color:'#252d59'});
  box(scene,windowFrame,0,2.6,-4.04,3.25,1.96,.13);
  box(scene,night,0,2.6,-3.95,3.04,1.75,.07);
  box(scene,windowFrame,0,2.6,-3.89,.075,1.8,.09);
  box(scene,windowFrame,0,2.61,-3.89,3.1,.07,.09);
  const star=new T.MeshBasicMaterial({color:'#ffddb3'});
  for (const [x,y,r] of [[-.95,3.22,.035],[-.41,2.91,.018],[.42,3.24,.022],[1.05,2.98,.036],[-1.13,2.34,.023],[.64,2.28,.019]]) {
    oval(scene,star,x,y,-3.88,r,r,.01);
  }
  const wood=mat('#925539');
  disc(scene,wood,.3,.87,0,.46,0);
  disc(scene,mat('#6d3f38'),1.58,.19,0,.91,0);
  disc(scene,mat('#ba7c4d'),1.64,.13,0,1.05,0);
  disc(scene,mat('#2e6b62'),1.51,.047,0,1.13,0);
  const trim=new T.TorusGeometry(1.43,.012,8,80);
  piece(scene,trim,mat('#bfca9a'),0,1.157,0).rotation.x=-Math.PI/2;

  const cone=new T.ConeGeometry(1,1,20);
  function friend(parent,x,z,profile,turn,seated=true) {
    const [,species,...colors]=profile;
    const puppet=new T.Group();
    parent.add(puppet);
    puppet.position.set(x,0,z);
    puppet.rotation.y=turn;
    const [skin,clothes,inner,seat]=colors.map(mat);
    if (seated) {
      const chair=mat('#765363');
      box(puppet,chair,0,.27,-.09,.67,.11,.63);
      box(puppet,seat,0,.73,-.37,.69,1.04,.17);
      for (const lx of [-.25,.25]) for (const lz of [-.29,.12]) box(puppet,chair,lx,.14,lz,.075,.27,.075);
    }
    oval(puppet,clothes,0,.91,0,.38,.51,.26);
    if (species==='penguin') oval(puppet,glints,0,.95,.19,.26,.33,.13);
    if (species==='hedgehog') {
      oval(puppet,inner,0,1.57,-.12,.405,.33,.29);
      for (const [x,y] of [[-.34,1.65],[-.25,1.78],[-.13,1.82],[0,1.84],[.13,1.82],[.25,1.78],[.34,1.65]]) {
        piece(puppet,cone,inner,x,y,-.075,.112,.30,.112).rotation.z=-x*1.8;
      }
    }
    oval(puppet,skin,0,1.44,.035,.375,.31,.31);
    for (const dir of [-1,1]) {
      oval(puppet,clothes,dir*.31,1.03,.11,.125,.21,.135);
      oval(puppet,skin,dir*.28,1.03,.31,.111,.087,.13);
      if (species==='cat'||species==='fox') {
        piece(puppet,cone,skin,dir*.235,1.697,0,.132,.33,.107).rotation.z=dir*-.27;
        piece(puppet,cone,inner,dir*.237,1.708,.067,.066,.17,.048).rotation.z=dir*-.27;
      } else if (species==='dog') {
        oval(puppet,inner,dir*.351,1.474,.015,.118,.239,.13).rotation.z=dir*.28;
      } else if (species==='axolotl') {
        for (const tier of [-1,0,1]) {
          oval(puppet,inner,dir*.377,1.47+tier*.075,.007,.18,.046,.058).rotation.z=dir*tier*.45;
        }
      } else if (['rabbit','bear','panda','frog'].includes(species)) {
        const tall=species==='rabbit';
        oval(puppet,species==='panda'?inner:skin,dir*.226,1.67,0,.137,tall?.29:.165,.115).rotation.z=dir*-.23;
        if (species==='bear'||tall) oval(puppet,inner,dir*.228,1.68,.087,.071,tall?.206:.085,.037).rotation.z=dir*-.23;
      }
      const eyeY=species==='frog'?1.661:1.49;
      const eyeX=dir*(species==='frog'?.21:.126);
      const eyeZ=species==='frog'?.104:.3;
      if (species==='panda') oval(puppet,inner,eyeX*1.14,1.476,.293,.082,.093,.027).rotation.z=dir*-.26;
      if (species==='penguin') oval(puppet,glints,eyeX,1.466,.29,.119,.143,.057);
      oval(puppet,ink,eyeX,eyeY,eyeZ,.036,.054,.024);
      oval(puppet,glints,eyeX+.009,eyeY+.02,eyeZ+.021,.01,.014,.006);
      if (!['penguin','panda','hedgehog'].includes(species)) {
        oval(puppet,inner,dir*.22,1.402,.27,.053,.025,.014);
      }
    }
    if (species==='penguin') {
      oval(puppet,inner,0,1.39,.362,.085,.034,.068);
    } else if (species==='frog'||species==='axolotl') {
      oval(puppet,ink,0,1.36,.339,.063,.011,.022);
    } else {
      oval(puppet,glints,0,1.36,.285,.117,.074,.075);
      oval(puppet,ink,0,1.396,.349,.033,.022,.025);
    }
    return puppet;
  }

  function cardTexture(name,answer,match) {
    const surface=document.createElement('canvas');
    surface.width=512;
    surface.height=290;
    const ctx=surface.getContext('2d');
    ctx.fillStyle=answer?(match?'#ffdc8a':'#fff0cc'):'#334875';
    ctx.beginPath();
    ctx.roundRect(1,1,510,288,30);
    ctx.fill();
    ctx.strokeStyle=answer?'#ba834d':'#ddc086';
    ctx.lineWidth=8;
    ctx.beginPath();
    ctx.roundRect(14,14,484,262,20);
    ctx.stroke();
    ctx.fillStyle=answer?'#47333a':'#f0d8a4';
    ctx.textAlign='center';
    ctx.font=answer?'600 53px sans-serif':'600 105px sans-serif';
    ctx.fillText(answer||'✦',256,answer?194:180,455);
    if (answer) {
      ctx.font='500 38px sans-serif';
      ctx.fillText(name,256,111);
    }
    const texture=new T.CanvasTexture(surface);
    texture.colorSpace=T.SRGBColorSpace;
    texture.anisotropy=Math.min(renderer.capabilities.getMaxAnisotropy(),8);
    return new T.MeshBasicMaterial({map:texture,transparent:true,alphaTest:.5,side:T.DoubleSide});
  }
  const portraitScene = new T.Scene();
  portraitScene.background = new T.Color('#777494');
  const portraitLamp = new T.DirectionalLight('#ffe4b7', 2.1);
  portraitLamp.position.set(-2, 4, 3);
  portraitScene.add(new T.HemisphereLight('#fff2db', '#7d88b0', 2), portraitLamp);
  const portraitCamera = new T.PerspectiveCamera(32, 1, .1, 10);
  portraitCamera.position.set(.28, 1.74, 2.15);
  portraitCamera.lookAt(0, 1.53, 0);
  renderer.setSize(80, 80, false);
  const portraits = new Map(cast.map(profile => {
    const model = friend(portraitScene, 0, 0, profile, 0, false);
    renderer.render(portraitScene, portraitCamera);
    portraitScene.remove(model);
    return [profile[1], canvas.toDataURL('image/png')];
  }));

  const seatGroup = new T.Group();
  const cardGroup = new T.Group();
  const handGroup = new T.Group();
  scene.add(seatGroup, cardGroup, handGroup);
  const seatsByCount = [
    [],
    [[0, -2.04]],
    [[-1.35, -1.34], [1.35, -1.34]],
    [[-1.84, .48], [0, -1.98], [1.84, .48]],
    [[-1.91, .62], [-.96, -1.66], [.96, -1.66], [1.91, .62]],
    [[-1.94, .57], [-1.45, -1.34], [0, -2.02], [1.45, -1.34], [1.94, .57]]
  ];
  const nameAnchor = new T.Vector3();
  const tableCamera = new T.Vector3(0, 3.31, 1.45);
  const tableTarget = new T.Vector3(0, 1.15, -.05);
  const seatedCamera = new T.Vector3(0, 2.65, 4.9);
  const seatedTarget = new T.Vector3(0, 1.21, -.12);
  const focus = new T.Vector3();
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const geometry = new T.PlaneGeometry(1, 1);
  const back = cardTexture('', '', false);
  let plates = [], cards = [], seatKey, cardKey, revealKey, tween, progress = 0;
  let targetMark, perfectNames = [], perfectIds = [];
  let wordView, wordKey;
  const seatHalo = new T.TorusGeometry(.48, .032, 8, 36);
  const haloMaterial = new T.MeshBasicMaterial({ color: '#ffda75' });
  const bubbles = new Map();
  let viewer;

  function positionStamps() {
    for (const [id, { node }] of bubbles) {
      const seat = plates.findIndex(plate => plate.uid === id);
      if (revealKey && (seat >= 0 || id === viewer)) {
        const position = id === viewer ? plates.length : seat;
        node.style.left = (position + .5) * 100 / (plates.length + 1) + '%';
        node.style.top = '96%';
      } else if (id === viewer) {
        node.style.left = '50%';
        node.style.top = '96%';
      } else if (seat >= 0) {
        nameAnchor.copy(plates[seat].position).project(camera);
        node.style.left = Math.max(9, Math.min(91, (nameAnchor.x * .5 + .5) * 100)) + '%';
        node.style.top = `max(36px, calc(${(.5 - nameAnchor.y * .5) * 100}% - 20px))`;
      }
    }
  }

  function positionWord() {
    if (!wordView) return;
    const plate = plates.find(seat => seat.uid === wordView.player);
    if (wordView.stage === 'result') {
      wordCard.style.left = '50%';
      wordCard.style.top = '48%';
    } else if (plate) {
      nameAnchor.copy(plate.wordSpot).project(camera);
      wordCard.style.left = Math.max(22, Math.min(78, (nameAnchor.x * .5 + .5) * 100)) + '%';
      wordCard.style.top = Math.max(46, Math.min(72, (.5 - nameAnchor.y * .5) * 100)) + '%';
    } else {
      wordCard.style.left = '50%';
      wordCard.style.top = '72%';
    }
  }

  function refreshWord(view) {
    wordView = view;
    wordCard.hidden = !view || (view.stage === 'result' && view.reason === 'timeout');
    wordRule.hidden = !view?.cardLabel || view.stage !== 'play';
    wordAwards.hidden = view?.stage !== 'result';
    stage.classList.toggle('word-ng', view?.stage === 'result' && view.reason === 'ng');
    stage.classList.toggle('word-self-active', view?.stage === 'play' && view.player === viewer);
    const key = view && `${view.stage}/${view.turn}/${view.word}/${view.player}`;
    if (key === wordKey) return;
    wordKey = key;
    if (!view) return;
    const hits = Object.values(view.hits ?? {});
    decorateWord(wordCard, view.word, view.stage === 'play' ? view.letterIndex : -1, hits);
    wordCard.classList.toggle('word-card-loss', view.stage === 'result');
    wordRule.textContent = view.cardLabel;
    wordAwards.replaceChildren(...Object.entries(view.points).map(([id, points]) => {
      const label = document.createElement('span');
      label.textContent = `${view.names[id]} +${points}`;
      label.className = points === 2 ? 'word-double' : '';
      return label;
    }));
    if (view.stage === 'play') {
      wordCard.style.transition = 'none';
      wordCard.style.left = '50%';
      wordCard.style.top = '48%';
      wordCard.getBoundingClientRect();
      wordCard.style.transition = '';
      if (!motion.matches && !wordRule.hidden) {
        wordRule.getAnimations().forEach(animation => animation.cancel());
        wordRule.animate([{ transform: 'rotateX(90deg)' }, { transform: 'rotateX(0deg)' }], { duration: 330, delay: 340, fill: 'backwards' });
      }
    } else if (!motion.matches && view.reason === 'ng') {
      wordCard.animate([
        { transform: 'scale(.75)', filter: 'brightness(1.5)' },
        { transform: 'scale(1.21)', offset: .48 },
        { transform: 'scale(1)' }
      ], { duration: 500, fill: 'both' });
    }
  }

  function draw() {
    camera.position.lerpVectors(seatedCamera, tableCamera, progress);
    camera.lookAt(focus.lerpVectors(seatedTarget, tableTarget, progress));
    camera.updateMatrixWorld();
    for (const { name, position } of plates) {
      nameAnchor.copy(position).project(camera);
      name.style.left = (nameAnchor.x * .5 + .5) * 100 + '%';
      name.style.top = (.5 - nameAnchor.y * .5) * 100 + '%';
    }
    positionStamps();
    positionWord();
    const flip = Math.max(0, Math.min(1, (progress - .37) / .63));
    for (const { tile, front } of cards) {
      tile.position.y = 1.167 + Math.sin(flip * Math.PI) * .13;
      tile.rotation.set(-Math.PI / 2, 0, 0);
      tile.rotateY(flip >= .5 ? (flip - 1) * Math.PI : flip * Math.PI);
      tile.material = front && flip >= .5 ? front : back;
    }
    renderer.render(scene, camera);
    drawGauge();
  }

  function drawGauge() {
    const visible = Number.isInteger(targetMark) && progress >= .56;
    meter.hidden = !visible;
    const finished = visible && progress >= .995;
    perfectBadge.hidden = !finished || !perfectNames.length;
    if (!visible || !gaugePen) return;
    const step = Math.min(1, (progress - .56) / .44);
    const reading = 1 + (targetMark - 1) * step;
    const angle = value => Math.PI * (1.14 + (value - 1) / 9 * .72);
    const x = 200, y = 152, radius = 111;
    const pen = gaugePen;
    pen.clearRect(0, 0, 400, 168);
    pen.lineWidth = 11;
    pen.lineCap = 'round';
    pen.strokeStyle = '#a39a8d';
    pen.beginPath();
    pen.arc(x, y, radius, angle(1), angle(10));
    pen.stroke();
    pen.font = '600 19px sans-serif';
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    for (let value = 1; value <= 10; value++) {
      const a = angle(value);
      pen.fillStyle = finished && value === targetMark ? '#ffd37a' : '#fff2d7';
      pen.fillText(String(value), x + Math.cos(a) * 136, y + Math.sin(a) * 136);
    }
    const a = angle(reading);
    pen.strokeStyle = '#ffce6e';
    pen.lineWidth = 9;
    pen.beginPath();
    pen.moveTo(x, y);
    pen.lineTo(x + Math.cos(a) * 104, y + Math.sin(a) * 104);
    pen.stroke();
    pen.fillStyle = '#ffce6e';
    pen.beginPath();
    pen.arc(x, y, 11, 0, Math.PI * 2);
    pen.fill();
    gaugeText.textContent = finished ? `正解 ${targetMark}` : String(Math.round(reading));
  }

  function resize() {
    const { width, height } = stage.getBoundingClientRect();
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.fov = Math.max(38, 2 * Math.atan(Math.tan(.54) / camera.aspect) * 180 / Math.PI);
    camera.updateProjectionMatrix();
    draw();
  }
  new ResizeObserver(resize).observe(stage);

  function placePlayers(players, self) {
    seatGroup.clear();
    handGroup.clear();
    nameplates.replaceChildren();
    const spots = seatsByCount[players.length];
    plates = players.map((player, index) => {
      const [x, z] = spots[index];
      const turn = Math.atan2(-x, -z) * .82;
      const profile = avatarProfile(player.avatar);
      friend(seatGroup, x, z, profile, turn);
      const name = document.createElement('span');
      name.textContent = player.name;
      name.dataset.player = player.uid;
      nameplates.append(name);
      const height = ['rabbit', 'hedgehog'].includes(profile[1]) ? 2.04 : 1.9;
      const halo = piece(seatGroup, seatHalo, haloMaterial, x, .043, z);
      halo.rotation.x = -Math.PI / 2;
      halo.visible = false;
      return {
        uid: player.uid, name, halo, position: new T.Vector3(x, height, z),
        wordSpot: new T.Vector3(x * .52, 1.21, z * .5)
      };
    });
    if (!self) return;
    const [, species, skin, shirt] = avatarProfile(self.avatar);
    for (const direction of [-1, 1]) {
      oval(handGroup, mat(shirt), direction * .56, 1.02, 1.57, .12, .125, .25).rotation.y = direction * .32;
      oval(handGroup, mat(skin), direction * .49, 1.11, 1.39, .12, .075, .16).rotation.y = direction * .32;
      if (['cat', 'fox', 'panda'].includes(species)) {
        oval(handGroup, glints, direction * .478, 1.153, 1.33, .09, .037, .11);
      }
    }
  }

  function placeCards(items) {
    for (const { front } of cards) {
      front?.map.dispose();
      front?.dispose();
    }
    cardGroup.clear();
    const columns = items.length > 4 ? 3 : 2;
    cards = items.flatMap((item, index) => {
      if (!item.answered) return [];
      const row = Math.floor(index / columns);
      const count = Math.min(columns, items.length - row * columns);
      const x = (index % columns - (count - 1) / 2) * .84;
      const z = items.length > columns ? row * .57 - .32 : -.035;
      const front = item.answer === undefined ? null : cardTexture(item.name, String(item.answer), item.winner);
      const tile = piece(cardGroup, geometry, back, x, 1.167, z, .78, .45);
      return [{ tile, front }];
    });
  }

  function animate(to) {
    cancelAnimationFrame(tween);
    if (motion.matches || progress === to) {
      progress = to;
      draw();
      return;
    }
    const from = progress;
    const start = performance.now();
    function tick(now) {
      const step = Math.min(1, (now - start) / 790);
      progress = from + (to - from) * step * step * (3 - 2 * step);
      draw();
      if (step < 1) tween = requestAnimationFrame(tick);
    }
    tween = requestAnimationFrame(tick);
  }

  return {
    portraits,
    updateStamps(stamps, ownUid) {
      viewer = ownUid;
      const keep = new Set();
      for (const stamp of stamps) {
        if (stamp.uid !== viewer && !plates.some(plate => plate.uid === stamp.uid)) continue;
        keep.add(stamp.uid);
        const current = bubbles.get(stamp.uid);
        if (current?.at === stamp.at && current.emoji === stamp.emoji) continue;
        current?.node.remove();
        const node = document.createElement('span');
        node.className = 'table-stamp';
        node.dataset.player = stamp.uid;
        node.textContent = stamp.emoji;
        stampLayer.append(node);
        bubbles.set(stamp.uid, { node, at: stamp.at, emoji: stamp.emoji });
      }
      for (const [id, stamp] of bubbles) {
        if (keep.has(id)) continue;
        stamp.node.remove();
        bubbles.delete(id);
      }
      positionStamps();
    },
    update(view) {
      stage.hidden = !view;
      if (!view) {
        cancelAnimationFrame(tween);
        progress = 0;
        revealKey = undefined;
        targetMark = undefined;
        meter.hidden = true;
        perfectBadge.hidden = true;
        refreshWord(null);
        return;
      }
      viewer = view.uid;
      const others = view.players.filter(player => player.uid !== view.uid).slice(0, 5);
      const self = view.players.find(player => player.uid === view.uid);
      const nextSeatKey = JSON.stringify([others, self]);
      if (nextSeatKey !== seatKey) {
        placePlayers(others, self);
        seatKey = nextSeatKey;
      }
      const nextCardKey = JSON.stringify(view.cards);
      if (nextCardKey !== cardKey) {
        placeCards(view.cards);
        cardKey = nextCardKey;
      }
      note.textContent = view.note;
      targetMark = view.meterTarget;
      perfectNames = view.perfect ?? [];
      perfectIds = view.perfectIds ?? [];
      refreshWord(view.word);
      for (const { uid, halo, name } of plates) {
        const active = view.word?.stage === 'play' && uid === view.word.player;
        name.classList.toggle('word-active', active);
        halo.visible = active || perfectIds.includes(uid);
      }
      perfectBadge.textContent = perfectNames.join('、') + ' ぴったり！';
      meter.dataset.target = targetMark ?? '';
      stage.classList.toggle('is-revealed', Boolean(view.reveal));
      if (view.reveal !== revealKey) {
        revealKey = view.reveal;
        if (view.reveal) {
          const { top, bottom } = stage.getBoundingClientRect();
          if (bottom < 140 || top > innerHeight - 140) {
            stage.scrollIntoView({ block: 'center', behavior: motion.matches ? 'auto' : 'smooth' });
          }
        }
        animate(view.reveal ? 1 : 0);
      } else {
        draw();
      }
    }
  };
}
