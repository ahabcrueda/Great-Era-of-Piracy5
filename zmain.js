import * as THREE from 'three';

const $ = (id) => document.getElementById(id);
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const fmt = (n) => Math.round(n).toLocaleString('ko-KR');

// 2.5D 범선 원화: 텍스처가 준비되면 절차형 상자형 메시 대신 사실적인 함선 원화를 사용한다.
let shipSpriteReady = false;
const shipSpriteTexture = new THREE.TextureLoader().load('./zship.png', () => {
  shipSpriteReady = true;
  applyShipSpriteArt();
}, undefined, (error) => {
  console.warn('범선 원화 zship.png를 불러오지 못했습니다. 절차형 모델을 사용합니다.', error);
});
function applyShipSpriteArt() {
  for (const group of [player, enemy, previewShip]) {
    if (!group?.userData?.artSprite) continue;
    for (const child of group.userData.proceduralArt || []) child.visible = false;
    group.userData.artSprite.visible = true;
  }
}

// 밸런스 수치는 프로토타입용 기준값이며 추후 조정할 수 있다.
const SHIPS = [
  {id:'caravel',name:'케러벨',tier:1,desc:'작고 빠른 초기 탐험선',speed:25,cargo:450,armor:12,hp:650,shipDamage:58,crewDamage:48,ammo:110,crew:28,length:12,width:4.0,mast:9,cost:500},
  {id:'carrack',name:'캐럭',tier:2,desc:'장거리 항해와 화물 수송에 적합한 함선',speed:22,cargo:850,armor:20,hp:900,shipDamage:68,crewDamage:55,ammo:140,crew:38,length:14,width:4.6,mast:10,cost:900},
  {id:'fluyt',name:'플류트',tier:3,desc:'화물 운송에 특화된 교역선',speed:24,cargo:1250,armor:14,hp:850,shipDamage:52,crewDamage:43,ammo:100,crew:30,length:15,width:4.7,mast:10,cost:1200},
  {id:'galleon',name:'갤리온',tier:4,desc:'화력과 적재량의 균형이 좋은 전투선',speed:21,cargo:1000,armor:32,hp:1200,shipDamage:90,crewDamage:70,ammo:180,crew:52,length:17,width:5.3,mast:12,cost:2200},
  {id:'frigate',name:'프리깃',tier:5,desc:'기동력이 뛰어난 다목적 군함',speed:29,cargo:780,armor:30,hp:1250,shipDamage:105,crewDamage:82,ammo:200,crew:58,length:18,width:5.4,mast:13,cost:3000},
  {id:'ship-of-line',name:'전열함',tier:6,desc:'정면 화력과 장갑을 중시한 대형 군함',speed:18,cargo:1150,armor:58,hp:1900,shipDamage:155,crewDamage:100,ammo:270,crew:82,length:22,width:6.6,mast:15,cost:5200},
  {id:'super-frigate',name:'슈퍼 프리깃',tier:7,desc:'프리깃의 기동성과 대형 함포를 결합한 함선',speed:27,cargo:1050,armor:48,hp:1800,shipDamage:175,crewDamage:120,ammo:290,crew:78,length:23,width:6.8,mast:16,cost:7600},
  {id:'man-of-war',name:'맨 오브 워',tier:8,desc:'압도적인 포문과 방어력을 가진 군함',speed:16,cargo:1450,armor:78,hp:2700,shipDamage:225,crewDamage:145,ammo:360,crew:112,length:27,width:8.0,mast:18,cost:11000},
  {id:'windjammer',name:'원드재머',tier:9,desc:'거대한 선체와 적재 능력을 갖춘 범선',speed:20,cargo:2600,armor:62,hp:3000,shipDamage:195,crewDamage:135,ammo:340,crew:100,length:28,width:8.4,mast:19,cost:15000},
  {id:'gods-servant',name:'신의 하수인',tier:10,desc:'윈드재머의 1.5배 크기. 항해사 3명을 태우는 특별 함선',speed:19,cargo:3900,armor:110,hp:5200,shipDamage:330,crewDamage:220,ammo:540,crew:180,length:42,width:12.6,mast:28.5,cost:0,slots:3,special:true},
  {id:'turtle',name:'거북선',tier:'특수',desc:'높은 장갑을 갖춘 한국식 돌격 전투함',speed:18,cargo:520,armor:92,hp:2500,shipDamage:165,crewDamage:150,ammo:240,crew:75,length:14,width:6.2,mast:7,cost:6500,slots:1,special:true},
  {id:'panokseon',name:'판옥선',tier:'특수',desc:'화력과 승선 인원을 활용하는 한국식 전투함',speed:20,cargo:760,armor:66,hp:2200,shipDamage:180,crewDamage:175,ammo:280,crew:96,length:18,width:7.8,mast:11,cost:7200,slots:1,special:true}
];

function legacySkillEffects(type, power) {
  switch (type) {
    case 'broadside': return [{ type: 'cannonVolley', multiplier: 1 + Math.max(0, power - 1) * 0.08 }];
    case 'repair': return [{ type: 'healMaxHullPct', percent: power }];
    case 'ammo': return [{ type: 'restoreAmmo', amount: power }];
    case 'speed': return [{ type: 'buff', stat: 'speed', multiplier: power, duration: 8 }];
    case 'damage': return [{ type: 'buff', stat: 'damage', multiplier: power, duration: 8 }];
    case 'armor': return [{ type: 'buff', stat: 'armor', amount: power, duration: 8 }];
    case 'crew': return [{ type: 'restoreCrew', amount: power }];
    case 'suppress': return [{ type: 'applyDebuff', status: 'weakened', duration: 8, power }];
    case 'dodge': return [{ type: 'dodge', duration: power }];
    default: return [];
  }
}

const NAVIGATORS = [
  {name:'이순신',origin:'역사 인물',role:'조선 수군 지휘관',skills:[['학익진','넓은 범위의 집중 포격','broadside',3],['철갑 수비','받는 피해 감소','armor',8],['필사즉생','내구도 일부 회복','repair',.24]],passive:['수군의 결의','장갑 +12','armor',12]},
  {name:'정화',origin:'역사 인물',role:'명나라 대항해가',skills:[['대원정','항해속도 증가','speed',1.35],['보급 정비','화약 보충','ammo',10],['원정 함대','대인 화력 강화','damage',1.25]],passive:['보급의 달인','화약 최대량 +8','ammo',8]},
  {name:'프랜시스 드레이크',origin:'역사 인물',role:'영국 사략선장',skills:[['기습 포격','강화 포탄 발사','broadside',3],['약탈 항로','항해속도 증가','speed',1.3],['노련한 포술','대함 화력 강화','damage',1.3]],passive:['사략선의 노련함','재장전 속도 증가','reload',.12]},
  {name:'호레이쇼 넬슨',origin:'역사 인물',role:'영국 해군 제독',skills:[['전열 돌파','강력한 집중 포격','broadside',4],['전투 지휘','대함 화력 강화','damage',1.35],['전열 재정비','내구도 회복','repair',.2]],passive:['전술적 우위','대함 화력 +8%','damage',.08]},
  {name:'정이상',origin:'역사 인물',role:'청나라 해적 연맹 지도자',skills:[['붉은 깃발','대인 화력 강화','damage',1.28],['함대 결집','선원 회복','crew',12],['포위 전술','적 포격 약화','suppress',.65]],passive:['연맹의 통솔','선원 최대 인원 +8','crew',8]},
  {name:'그레이스 오말리',origin:'역사 인물',role:'아일랜드 해상 지도자',skills:[['폭풍 항해','항해속도 증가','speed',1.4],['연안 기습','강화 포격','broadside',2],['선원 독려','선원 회복','crew',10]],passive:['거친 바다의 여왕','항해속도 +6%','speed',.06]},
  {name:'앤 보니',origin:'역사 인물',role:'해적',skills:[['쌍권총 사격','대인 화력 강화','damage',1.35],['과감한 돌격','강화 포격','broadside',2],['전리품 수리','내구도 회복','repair',.16]],passive:['대담한 기습','대인 화력 +10%','crewDamage',.1]},
  {name:'메리 리드',origin:'역사 인물',role:'해적',skills:[['검의 맹세','선원 회복','crew',10],['근접 제압','적 포격 약화','suppress',.7],['침착한 조준','강화 포격','broadside',2]],passive:['전투의 집중','대인 화력 +8%','crewDamage',.08]},
  {name:'에드워드 티치',origin:'역사 인물',role:'검은수염으로 알려진 해적',skills:[['검은 연기','적 포격 약화','suppress',.55],['공포의 일제사격','강화 포격','broadside',4],['전리품 보수','내구도 회복','repair',.18]],passive:['공포의 악명','대인 화력 +12%','crewDamage',.12]},
  {name:'바솔로뮤 로버츠',origin:'역사 인물',role:'해적 선장',skills:[['검은 깃발','대함 화력 강화','damage',1.32],['쾌속 추격','항해속도 증가','speed',1.32],['탄약 분배','화약 보충','ammo',8]],passive:['빠른 추격','항해속도 +5%','speed',.05]},
  {name:'헨리 모건',origin:'역사 인물',role:'사략선장',skills:[['상륙 준비','선원 회복','crew',14],['요새 제압','강화 포격','broadside',3],['전리품 수리','내구도 회복','repair',.2]],passive:['약탈자의 경험','화물 적재 효율 +8%','cargo',.08]},
  {name:'윌리엄 키드',origin:'역사 인물',role:'사략선장',skills:[['정밀 포격','강화 포격','broadside',2],['긴급 보급','화약 보충','ammo',10],['긴급 수리','내구도 회복','repair',.22]],passive:['선박 관리','내구도 회복 효과 +10%','repair',.1]},
  {name:'장 라피트',origin:'역사 인물',role:'해적·사략선장',skills:[['안개 속 기습','회피 강화','dodge',4],['밀수품 보급','화약 보충','ammo',8],['측면 사격','강화 포격','broadside',3]],passive:['밀수 항로','항해속도 +4%','speed',.04]},
  {name:'새뮤얼 벨러미',origin:'역사 인물',role:'해적 선장',skills:[['검은 종기','대함 화력 강화','damage',1.3],['전리품 확보','선원 회복','crew',9],['빠른 선회','회피 강화','dodge',3]],passive:['검은 샘의 기동력','재장전 속도 증가','reload',.1]},
  {name:'찰스 베인',origin:'역사 인물',role:'해적 선장',skills:[['무자비한 포격','강화 포격','broadside',3],['포탄 회피','회피 강화','dodge',4],['화약 확보','화약 보충','ammo',7]],passive:['무모한 돌격','대함 화력 +7%','damage',.07]},
  {name:'하이르 앗 딘 바르바로사',origin:'역사 인물',role:'오스만 해군 지휘관',skills:[['지중해의 포화','강화 포격','broadside',4],['함대 수리','내구도 회복','repair',.22],['함대 기동','항해속도 증가','speed',1.3]],passive:['해전의 노련함','장갑 +10','armor',10]},
  {name:'투르구트 레이스',origin:'역사 인물',role:'오스만 해군 제독',skills:[['해협 봉쇄','적 포격 약화','suppress',.6],['연속 포격','강화 포격','broadside',3],['노련한 항해','항해속도 증가','speed',1.25]],passive:['지중해의 사냥꾼','대함 화력 +9%','damage',.09]},
  {name:'페르디난드 마젤란',origin:'역사 인물',role:'탐험가·항해가',skills:[['세계 일주 항로','항해속도 증가','speed',1.4],['항로 계산','회피 강화','dodge',3],['장거리 보급','화약 보충','ammo',7]],passive:['항로 개척','항해속도 +7%','speed',.07]},
  {name:'바스쿠 다 가마',origin:'역사 인물',role:'포르투갈 항해가',skills:[['인도 항로','항해속도 증가','speed',1.3],['보급품 확보','화약 보충','ammo',8],['함선 정비','내구도 회복','repair',.17]],passive:['원양 항해','화물 적재 효율 +6%','cargo',.06]},
  {name:'제임스 쿡',origin:'역사 인물',role:'영국 탐험가·항해가',skills:[['정밀 측량','강화 포격','broadside',2],['항해 지도','회피 강화','dodge',3],['선체 점검','내구도 회복','repair',.2]],passive:['정확한 항해','회피 시간 +1초','dodge',1]},
  {name:'로베르 쉬르쿠프',origin:'역사 인물',role:'프랑스 사략선장',skills:[['빠른 기습','강화 포격','broadside',3],['추격 항해','항해속도 증가','speed',1.35],['전투 수리','내구도 회복','repair',.18]],passive:['기습 전술','재장전 속도 증가','reload',.11]},
  {name:'알바로 데 바산',origin:'역사 인물',role:'스페인 해군 제독',skills:[['대함 포격','강화 포격','broadside',4],['방어 진형','장갑 강화','armor',10],['함대 보급','화약 보충','ammo',9]],passive:['함대 지휘','장갑 +8','armor',8]},
  {name:'잭 스패로우',origin:'캐리비안의 해적 등장인물',role:'검은 진주의 선장',skills:[['기막힌 임기응변','회피 강화','dodge',5],['운 좋은 한 발','강화 포격','broadside',2],['슬쩍 챙긴 화약','화약 보충','ammo',6]],passive:['운명의 장난','일정 확률로 화약 소모 무시','freeShot',.12]},
  {name:'헥터 바르보사',origin:'캐리비안의 해적 등장인물',role:'해적 선장',skills:[['저주받은 일제사격','강화 포격','broadside',4],['선원 독려','선원 회복','crew',12],['선장 수리법','내구도 회복','repair',.2]],passive:['죽음도 피하는 집념','내구도 +8%','hull',.08]},
  {name:'데이비 존스',origin:'캐리비안의 해적 등장인물',role:'플라잉 더치맨의 선장',skills:[['심연의 포격','강화 포격','broadside',5],['바다의 저주','적 포격 약화','suppress',.5],['심해의 회복','내구도 회복','repair',.25]],passive:['심해의 선장','장갑 +14','armor',14]},
  {name:'사오 펭',origin:'캐리비안의 해적 등장인물',role:'싱가포르 해적 영주',skills:[['해적 영주의 명령','선원 회복','crew',14],['정교한 측면 사격','강화 포격','broadside',3],['항구의 보급망','화약 보충','ammo',8]],passive:['해상 교역망','화물 적재 효율 +10%','cargo',.1]},
  {name:'아르만도 살라자르',origin:'캐리비안의 해적 등장인물',role:'유령선 선장',skills:[['침묵의 추격','항해속도 증가','speed',1.38],['죽음의 포격','강화 포격','broadside',4],['유령의 기동','회피 강화','dodge',4]],passive:['바다의 망령','적 포탄 피해 -8%','damageReduction',.08]},
  {name:'에드워드 티그',origin:'캐리비안의 해적 등장인물',role:'해적 법전의 수호자',skills:[['해적 법전','적 포격 약화','suppress',.7],['노련한 포술','강화 포격','broadside',3],['항해사의 직감','회피 강화','dodge',3]],passive:['해적의 규율','재장전 속도 증가','reload',.13]},
  {name:'검은수염',origin:'캐리비안의 해적 등장인물',role:'앤 여왕의 복수호 선장',skills:[['마법의 검','대함 화력 강화','damage',1.45],['검은 연기','적 포격 약화','suppress',.55],['공포의 포격','강화 포격','broadside',4]],passive:['어둠의 기운','대인 화력 +12%','crewDamage',.12]},
  {name:'조카르 선장',origin:'캐리비안의 해적 등장인물',role:'해적 영주',skills:[['해적 영주의 포격','강화 포격','broadside',3],['측면 기동','회피 강화','dodge',3],['함대 보급','화약 보충','ammo',7]],passive:['형제단의 인맥','화약 최대량 +6','ammo',6]},
  ].map((n,i)=>({
    id:`nav-${i+1}`, index:i, ...n,
    skills:n.skills.map((s,j)=>({name:s[0],desc:s[1],type:s[2],power:s[3],key:['J','K','L'][j],effects:legacySkillEffects(s[2],s[3])})),
    passive:{name:n.passive[0],desc:n.passive[1],type:n.passive[2],value:n.passive[3],effects:[]}
  }));

// 복합 효과 예시: 한 번의 발동으로 여러 효과가 순서대로 적용된다.
NAVIGATORS[0].skills[0].desc = '일제 사격 · 대함 화력 비례 추가 피해 · 최대 내구도 20% 회복';
NAVIGATORS[0].skills[0].effects = [
  {type:'cannonVolley', multiplier:1},
  {type:'damageByShipPower', ratio:.65},
  {type:'healMaxHullPct', percent:.20}
];
NAVIGATORS[3].skills[1].desc = '피해 · 현재 내구도 비례 추가 피해 · 받는 피해 50% 감소';
NAVIGATORS[3].skills[1].effects = [
  {type:'directDamage', multiplier:1},
  {type:'damageByCurrentHull', ratio:.35},
  {type:'damageReduction', reduction:.50, duration:7}
];
NAVIGATORS[24].skills[1].desc = '피해 · 화력 약화 · 방어 노출 · 기동 저하';
NAVIGATORS[24].skills[1].effects = [
  {type:'directDamage', multiplier:1},
  {type:'applyDebuff', status:'weakened', duration:10, power:.72},
  {type:'applyDebuff', status:'exposed', duration:10, power:1.25},
  {type:'applyDebuff', status:'slowed', duration:10, power:.70}
];
NAVIGATORS[28].skills[0].desc = '피해 · 6초간 화상 지속 피해';
NAVIGATORS[28].skills[0].effects = [
  {type:'directDamage', multiplier:1.1},
  {type:'damageOverTime', status:'burning', duration:6, interval:1, ratio:.13}
];
NAVIGATORS[24].passive.desc = '장갑 +14 · 피격 시 적 디버프 수에 비례해 반격';
NAVIGATORS[24].passive.effects = [
  {type:'counterattackOnHit', baseRatio:.12, perDebuffRatio:.16, cap:5}
];


// v0.6.0: 모든 항해사의 액티브 스킬을 전면 재설계한다.
// 하나의 스킬은 복수 효과를 순서대로 적용한다. 패시브는 기존 고유 특성을 유지한다.
const SkillEffect = {
  volley: (multiplier=1) => ({type:'cannonVolley',multiplier}),
  hit: (multiplier=1) => ({type:'directDamage',multiplier}),
  power: (ratio) => ({type:'damageByShipPower',ratio}),
  currentHull: (ratio) => ({type:'damageByCurrentHull',ratio}),
  debuffDamage: (ratio,cap=5) => ({type:'damageByDebuffs',ratio,cap}),
  heal: (percent) => ({type:'healMaxHullPct',percent}),
  ammo: (amount) => ({type:'restoreAmmo',amount}),
  crew: (amount) => ({type:'restoreCrew',amount}),
  buff: (stat,multiplier,duration=10) => ({type:'buff',stat,multiplier,duration}),
  armor: (amount,duration=10) => ({type:'buff',stat:'armor',amount,duration}),
  reduce: (reduction,duration=8) => ({type:'damageReduction',reduction,duration}),
  dodge: (duration=3) => ({type:'dodge',duration}),
  debuff: (status,power,duration=8) => ({type:'applyDebuff',status,power,duration}),
  dot: (duration=6,ratio=.1,interval=1) => ({type:'damageOverTime',status:'burning',duration,ratio,interval}),
  turn: (multiplier,duration=8) => ({type:'buff',stat:'turn',multiplier,duration}),
  reload: (multiplier=.75,duration=10) => ({type:'buff',stat:'reload',multiplier,duration})
};
const makeActive = (name,cooldown,effects) => ({
  name, cooldown, key:'', effects,
  desc: effects.map(effect => effectText(effect)).join(' · ')
});
const REWORKED_ACTIVE_SKILLS = [
  [
    makeActive('학익진 전개',18,[SkillEffect.volley(1.25),SkillEffect.power(.55),SkillEffect.heal(.12)]),
    makeActive('현자총통 방진',20,[SkillEffect.armor(22,10),SkillEffect.reduce(.22,8),SkillEffect.debuff('weakened',.78,8)]),
    makeActive('필사즉생',24,[SkillEffect.hit(1.35),SkillEffect.debuffDamage(.12,4),SkillEffect.heal(.20)])
  ],
  [
    makeActive('보급선 재정비',18,[SkillEffect.ammo(38),SkillEffect.heal(.08),SkillEffect.crew(8)]),
    makeActive('원양 기동술',20,[SkillEffect.buff('speed',1.28,12),SkillEffect.turn(1.42,12)]),
    makeActive('해상 교역로 차단',18,[SkillEffect.hit(1.15),SkillEffect.debuff('exposed',1.22,9),SkillEffect.debuff('slowed',.76,9)])
  ],
  [
    makeActive('사략선 기습',17,[SkillEffect.volley(1.35),SkillEffect.debuff('exposed',1.2,8)]),
    makeActive('황금 사냥',19,[SkillEffect.buff('speed',1.22,10),SkillEffect.turn(1.5,10),SkillEffect.debuff('slowed',.82,7)]),
    makeActive('약탈품 분배',20,[SkillEffect.hit(.85),SkillEffect.ammo(26),SkillEffect.crew(10)])
  ],
  [
    makeActive('전열 돌파 사격',20,[SkillEffect.volley(1.65),SkillEffect.power(.3),SkillEffect.debuff('exposed',1.25,8)]),
    makeActive('전투 지휘',20,[SkillEffect.buff('damage',1.32,12),SkillEffect.reload(.78,12),SkillEffect.reduce(.15,8)]),
    makeActive('최후의 전열',24,[SkillEffect.hit(1.2),SkillEffect.reduce(.42,8),SkillEffect.armor(16,8)])
  ],
  [
    makeActive('붉은 깃발의 포위',18,[SkillEffect.volley(1.18),SkillEffect.debuff('slowed',.72,10),SkillEffect.debuff('weakened',.82,10)]),
    makeActive('연맹 함대 결집',20,[SkillEffect.crew(22),SkillEffect.buff('damage',1.16,9),SkillEffect.buff('speed',1.1,9)]),
    makeActive('사방 봉쇄망',22,[SkillEffect.hit(.9),SkillEffect.debuffDamage(.2,5),SkillEffect.debuff('exposed',1.18,9)])
  ],
  [
    makeActive('폭풍의 여왕',18,[SkillEffect.buff('speed',1.34,11),SkillEffect.turn(1.55,11),SkillEffect.dodge(2)]),
    makeActive('연안 화공 기습',19,[SkillEffect.hit(1.15),SkillEffect.dot(8,.12),SkillEffect.debuff('slowed',.82,8)]),
    makeActive('파도 타기',20,[SkillEffect.reduce(.32,8),SkillEffect.dodge(3),SkillEffect.turn(1.3,8)])
  ],
  [
    makeActive('쌍권총 일제사격',16,[SkillEffect.volley(1.25),SkillEffect.hit(.35),SkillEffect.debuff('weakened',.8,8)]),
    makeActive('무모한 승선 돌격',20,[SkillEffect.hit(1.15),SkillEffect.crew(16),SkillEffect.debuff('exposed',1.2,8)]),
    makeActive('약탈자의 생존술',21,[SkillEffect.heal(.18),SkillEffect.ammo(24),SkillEffect.reduce(.18,7)])
  ],
  [
    makeActive('칼날 폭풍',18,[SkillEffect.hit(1.05),SkillEffect.debuff('slowed',.72,9),SkillEffect.debuff('exposed',1.16,7)]),
    makeActive('결사의 방어',20,[SkillEffect.reduce(.48,7),SkillEffect.heal(.1),SkillEffect.armor(12,7)]),
    makeActive('갑판 제압',19,[SkillEffect.hit(1.2),SkillEffect.debuff('weakened',.7,9),SkillEffect.dot(5,.08)])
  ],
  [
    makeActive('검은 연막',18,[SkillEffect.debuff('weakened',.62,10),SkillEffect.debuff('slowed',.7,10),SkillEffect.dodge(2)]),
    makeActive('공포의 일제사격',21,[SkillEffect.volley(1.72),SkillEffect.debuff('exposed',1.28,8),SkillEffect.dot(6,.1)]),
    makeActive('전리품 선체 보수',22,[SkillEffect.heal(.2),SkillEffect.ammo(30),SkillEffect.crew(8)])
  ],
  [
    makeActive('검은 깃발의 위압',19,[SkillEffect.hit(1.05),SkillEffect.buff('damage',1.28,11),SkillEffect.debuff('weakened',.82,8)]),
    makeActive('쾌속 추격 항로',18,[SkillEffect.buff('speed',1.3,12),SkillEffect.turn(1.35,12)]),
    makeActive('탄약 분배 명령',18,[SkillEffect.ammo(34),SkillEffect.reload(.72,12),SkillEffect.crew(6)])
  ],
  [
    makeActive('상륙 전 사기 고양',19,[SkillEffect.crew(24),SkillEffect.reduce(.2,9),SkillEffect.buff('damage',1.12,9)]),
    makeActive('요새 제압 포격',21,[SkillEffect.volley(1.5),SkillEffect.power(.35),SkillEffect.debuff('exposed',1.2,9)]),
    makeActive('전리품 긴급 보수',22,[SkillEffect.heal(.19),SkillEffect.ammo(22),SkillEffect.armor(10,10)])
  ],
  [
    makeActive('정밀 측거 사격',18,[SkillEffect.volley(1.58),SkillEffect.debuff('exposed',1.24,9)]),
    makeActive('비상 탄약고 개방',18,[SkillEffect.ammo(42),SkillEffect.reload(.8,9),SkillEffect.reduce(.12,8)]),
    makeActive('선체 응급 수리',22,[SkillEffect.heal(.24),SkillEffect.armor(14,9),SkillEffect.crew(5)])
  ],
  [
    makeActive('안개 속 기습 항해',18,[SkillEffect.dodge(3.5),SkillEffect.buff('speed',1.2,10),SkillEffect.turn(1.35,10)]),
    makeActive('밀수 화약 은닉고',20,[SkillEffect.ammo(36),SkillEffect.power(.3),SkillEffect.buff('damage',1.12,8)]),
    makeActive('측면 연속 포격',19,[SkillEffect.volley(1.48),SkillEffect.debuff('slowed',.72,9),SkillEffect.debuff('exposed',1.15,7)])
  ],
  [
    makeActive('검은 파도 돌격',18,[SkillEffect.hit(1.22),SkillEffect.dot(7,.13),SkillEffect.buff('speed',1.12,8)]),
    makeActive('전리품으로 사기 회복',19,[SkillEffect.crew(18),SkillEffect.heal(.1),SkillEffect.buff('damage',1.12,8)]),
    makeActive('급선회 반격',18,[SkillEffect.turn(1.8,9),SkillEffect.dodge(2.5),SkillEffect.reduce(.16,7)])
  ],
  [
    makeActive('무자비한 집중 포격',20,[SkillEffect.volley(1.7),SkillEffect.debuffDamage(.16,5)]),
    makeActive('포탄 사이로',19,[SkillEffect.dodge(3.5),SkillEffect.buff('speed',1.16,9),SkillEffect.turn(1.3,9)]),
    makeActive('화약고 약탈',18,[SkillEffect.ammo(38),SkillEffect.reload(.75,10),SkillEffect.crew(5)])
  ],
  [
    makeActive('지중해의 포화',20,[SkillEffect.volley(1.58),SkillEffect.power(.42),SkillEffect.debuff('exposed',1.22,8)]),
    makeActive('함대 수리 지휘',21,[SkillEffect.heal(.22),SkillEffect.crew(14),SkillEffect.reduce(.18,8)]),
    makeActive('초승달 기동',18,[SkillEffect.turn(1.5,11),SkillEffect.armor(18,11),SkillEffect.buff('speed',1.12,8)])
  ],
  [
    makeActive('해협 봉쇄',19,[SkillEffect.hit(.92),SkillEffect.debuff('slowed',.62,11),SkillEffect.debuff('weakened',.76,11)]),
    makeActive('연속 포문 사격',17,[SkillEffect.volley(1.28),SkillEffect.reload(.82,9),SkillEffect.debuff('exposed',1.15,7)]),
    makeActive('노련한 해협 항해',18,[SkillEffect.buff('speed',1.2,10),SkillEffect.turn(1.42,10),SkillEffect.dodge(1.8)])
  ],
  [
    makeActive('세계 일주 항로',18,[SkillEffect.buff('speed',1.38,13),SkillEffect.turn(1.38,13),SkillEffect.dodge(1.5)]),
    makeActive('천문 항법 계산',20,[SkillEffect.dodge(3.2),SkillEffect.reduce(.22,8),SkillEffect.turn(1.2,8)]),
    makeActive('장거리 원정 보급',19,[SkillEffect.ammo(32),SkillEffect.heal(.1),SkillEffect.crew(10)])
  ],
  [
    makeActive('인도양 순풍',18,[SkillEffect.buff('speed',1.3,11),SkillEffect.turn(1.22,11),SkillEffect.crew(5)]),
    makeActive('보급품 확보 작전',19,[SkillEffect.ammo(40),SkillEffect.buff('damage',1.15,9),SkillEffect.reload(.88,9)]),
    makeActive('선체 정밀 점검',22,[SkillEffect.heal(.2),SkillEffect.armor(16,10),SkillEffect.reduce(.12,8)])
  ],
  [
    makeActive('정밀 측량 포격',18,[SkillEffect.hit(1.28),SkillEffect.debuff('exposed',1.22,10),SkillEffect.debuffDamage(.1,4)]),
    makeActive('안전 항로 유도',18,[SkillEffect.turn(1.42,10),SkillEffect.dodge(2.5),SkillEffect.buff('speed',1.12,10)]),
    makeActive('선체 구조 보강',21,[SkillEffect.heal(.19),SkillEffect.reduce(.2,9),SkillEffect.armor(10,9)])
  ],
  [
    makeActive('사략선 고속 기습',18,[SkillEffect.volley(1.42),SkillEffect.buff('speed',1.18,9),SkillEffect.debuff('exposed',1.15,7)]),
    makeActive('추격 선회',18,[SkillEffect.buff('speed',1.28,11),SkillEffect.turn(1.42,11)]),
    makeActive('전투 중 긴급 수리',21,[SkillEffect.heal(.17),SkillEffect.ammo(24),SkillEffect.reduce(.16,8)])
  ],
  [
    makeActive('대함 집중 포격',20,[SkillEffect.volley(1.72),SkillEffect.power(.32),SkillEffect.debuff('exposed',1.24,8)]),
    makeActive('방어 전열 형성',20,[SkillEffect.armor(24,11),SkillEffect.reduce(.28,9),SkillEffect.debuff('weakened',.85,8)]),
    makeActive('함대 화약 보급',18,[SkillEffect.ammo(38),SkillEffect.crew(10),SkillEffect.reload(.84,9)])
  ],
  [
    makeActive('기막힌 임기응변',17,[SkillEffect.dodge(4),SkillEffect.buff('speed',1.18,9),SkillEffect.turn(1.32,9)]),
    makeActive('운 좋은 한 발',19,[SkillEffect.hit(1.65),SkillEffect.debuffDamage(.18,3),SkillEffect.reload(.82,7)]),
    makeActive('슬쩍 챙긴 화약',18,[SkillEffect.ammo(34),SkillEffect.dodge(1.5),SkillEffect.buff('speed',1.1,8)])
  ],
  [
    makeActive('저주받은 일제사격',20,[SkillEffect.volley(1.62),SkillEffect.dot(7,.12),SkillEffect.debuff('exposed',1.18,8)]),
    makeActive('선원 독려의 함성',18,[SkillEffect.crew(22),SkillEffect.heal(.08),SkillEffect.buff('damage',1.14,9)]),
    makeActive('불사자의 수리법',22,[SkillEffect.heal(.22),SkillEffect.reduce(.22,9),SkillEffect.armor(12,9)])
  ],
  [
    makeActive('심연의 포격',21,[SkillEffect.volley(1.82),SkillEffect.power(.4),SkillEffect.debuff('exposed',1.28,9)]),
    makeActive('바다의 저주',19,[SkillEffect.debuff('weakened',.58,12),SkillEffect.debuff('slowed',.68,12),SkillEffect.dot(8,.1)]),
    makeActive('심해의 회복',22,[SkillEffect.heal(.25),SkillEffect.reduce(.2,9),SkillEffect.ammo(20)])
  ],
  [
    makeActive('해적 영주의 명령',19,[SkillEffect.crew(24),SkillEffect.buff('damage',1.18,10),SkillEffect.reduce(.12,8)]),
    makeActive('정교한 측면 사격',18,[SkillEffect.volley(1.52),SkillEffect.debuff('exposed',1.2,9),SkillEffect.reload(.88,8)]),
    makeActive('항구의 보급망',18,[SkillEffect.ammo(42),SkillEffect.heal(.08),SkillEffect.crew(8)])
  ],
  [
    makeActive('침묵의 추격',18,[SkillEffect.buff('speed',1.34,11),SkillEffect.turn(1.38,11),SkillEffect.dodge(1.5)]),
    makeActive('죽음의 포격',20,[SkillEffect.volley(1.66),SkillEffect.debuff('weakened',.7,10),SkillEffect.debuff('exposed',1.18,8)]),
    makeActive('유령선의 기동',20,[SkillEffect.dodge(4),SkillEffect.reduce(.25,8),SkillEffect.turn(1.28,8)])
  ],
  [
    makeActive('해적 법전의 판결',19,[SkillEffect.hit(.9),SkillEffect.debuff('weakened',.72,10),SkillEffect.debuff('exposed',1.16,8)]),
    makeActive('노련한 포술 교범',18,[SkillEffect.volley(1.48),SkillEffect.reload(.74,11),SkillEffect.power(.2)]),
    makeActive('항해사의 직감',19,[SkillEffect.dodge(3),SkillEffect.turn(1.42,10),SkillEffect.buff('speed',1.14,10)])
  ],
  [
    makeActive('마법의 검격',20,[SkillEffect.hit(1.4),SkillEffect.debuffDamage(.2,5),SkillEffect.dot(7,.13)]),
    makeActive('검은 연기 장막',19,[SkillEffect.debuff('weakened',.62,11),SkillEffect.debuff('slowed',.72,11),SkillEffect.dodge(2)]),
    makeActive('공포의 포격',21,[SkillEffect.volley(1.72),SkillEffect.debuff('exposed',1.25,9),SkillEffect.buff('damage',1.12,8)])
  ],
  [
    makeActive('해적 영주의 포격',19,[SkillEffect.volley(1.5),SkillEffect.debuff('weakened',.78,9),SkillEffect.debuff('exposed',1.16,8)]),
    makeActive('측면 기동 전술',18,[SkillEffect.buff('speed',1.22,10),SkillEffect.turn(1.5,10),SkillEffect.reduce(.14,8)]),
    makeActive('형제단의 비밀 보급',18,[SkillEffect.ammo(40),SkillEffect.crew(12),SkillEffect.heal(.08)])
  ]
];
if (REWORKED_ACTIVE_SKILLS.length !== NAVIGATORS.length || REWORKED_ACTIVE_SKILLS.some(skills => skills.length !== 3)) {
  throw new Error('항해사 액티브 스킬 데이터는 30명 × 3개여야 합니다.');
}
NAVIGATORS.forEach((navigator,index)=>{
  navigator.skills = REWORKED_ACTIVE_SKILLS[index].map((skill,slot)=>({...skill,key:['J','K','L'][slot]}));
});

// 함선 해금 진행도: 일반 함선 10종은 정해진 순서대로 영구 해금한다.
const MAIN_SHIP_ORDER = [
  'caravel','carrack','fluyt','galleon','frigate',
  'ship-of-line','super-frigate','man-of-war','windjammer','gods-servant'
];
const SPECIAL_SHIP_RULES = {
  turtle: { prerequisite: 'ship-of-line', label: '전열함 해금 후 이용 가능' },
  panokseon: { prerequisite: 'man-of-war', label: '맨 오브 워 해금 후 이용 가능' }
};
const SAVE_KEY = 'great-era-of-piracy-progress-v2';

function readProgress() {
  const fallback = { gold: 2500, unlockedShipIds: ['caravel'], selectedShipId: 'caravel' };
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    const savedIds = Array.isArray(parsed.unlockedShipIds) ? parsed.unlockedShipIds : ['caravel'];
    // 기본 함선은 앞에서부터 연속으로 해금되어야 한다.
    const unlocked = ['caravel'];
    for (const id of MAIN_SHIP_ORDER.slice(1)) {
      if (savedIds.includes(id)) unlocked.push(id);
      else break;
    }
    // 한국 특수 함선은 별도의 해금 조건을 적용한다.
    for (const [id, rule] of Object.entries(SPECIAL_SHIP_RULES)) {
      if (savedIds.includes(id) && unlocked.includes(rule.prerequisite)) unlocked.push(id);
    }
    const gold = Number.isFinite(Number(parsed.gold)) ? Math.max(0, Number(parsed.gold)) : fallback.gold;
    const selectedShipId = unlocked.includes(parsed.selectedShipId) ? parsed.selectedShipId : 'caravel';
    return { gold, unlockedShipIds: unlocked, selectedShipId };
  } catch (error) {
    console.warn('저장된 진행도를 불러오지 못했습니다. 기본 진행도로 시작합니다.', error);
    return fallback;
  }
}
const savedProgress = readProgress();
const startingShip = SHIPS.find(s => s.id === savedProgress.selectedShipId) || SHIPS[0];

const state = {
  ship: startingShip,
  navigators:[0,1,22],
  cargo:750,
  started:false,
  keys:{},
  speed:0,
  throttle:0, // 0 정지, 1~4 전진 단계
  rudder:0,
  heading:0,
  cameraZoom:1,
  cameraYaw:0,
  cameraPitch:0,
  freeLook:false,
  hull:startingShip.hp,
  ammo:startingShip.ammo,
  crew:startingShip.crew,
  gold:savedProgress.gold,
  unlockedShipIds:[...savedProgress.unlockedShipIds],
  enemyHull:700,
  enemyMaxHull:700,
  enemyAlive:true,
  enemyRespawn:0,
  enemyFire:3,
  enemyAmmo:30,
  enemyDebuffs:[],
  fortPhase:'inactive',
  fortTradeTons:0,
  fortTradeGoal:300,
  fortTradeReward:0,
  reload:0,
  playerBuffs:{speedUntil:0,damageUntil:0,armorUntil:0,dodgeUntil:0,damageReduction:1,damageReductionUntil:0,enemyWeakUntil:0,enemyWeak:1},
  lastToast:0,
  clock:0
};

// Procedural canvas textures give the wooden hull, deck and sails visible material grain
// without requiring remote image assets or additional downloads.
function makeWoodTexture(baseColor, seamColor, grainColor, plankRows=22){
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=512;
  const ctx=canvas.getContext('2d');ctx.fillStyle=baseColor;ctx.fillRect(0,0,512,512);
  for(let row=0;row<plankRows;row++){
    const y=row*512/plankRows, h=512/plankRows;
    ctx.fillStyle=(row%2?'rgba(255,220,160,.035)':'rgba(25,12,5,.055)');ctx.fillRect(0,y,512,h);
    ctx.strokeStyle=seamColor;ctx.lineWidth=1.4;ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(512,y);ctx.stroke();
    const offset=(row%2)*42;
    for(let x=offset;x<512;x+=128){ctx.strokeStyle='rgba(22,12,7,.2)';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x,y+h);ctx.stroke();}
  }
  // Irregular fine grain lines make the finish read as wood rather than a flat brown surface.
  for(let i=0;i<300;i++){
    const x=(i*73)%512, y=(i*151+Math.sin(i*1.7)*37+512)%512;
    const len=18+(i*29)%115;
    ctx.strokeStyle=grainColor;ctx.globalAlpha=.12+((i*17)%35)/100;ctx.lineWidth=.5+((i*7)%10)/10;
    ctx.beginPath();ctx.moveTo(x,y);
    ctx.bezierCurveTo(x+len*.28,y+Math.sin(i)*2,x+len*.7,y+Math.cos(i*.7)*3,x+len,y+Math.sin(i*1.2)*2);ctx.stroke();
  }
  ctx.globalAlpha=1;
  const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;
  tex.wrapS=THREE.RepeatWrapping;tex.wrapT=THREE.RepeatWrapping;tex.anisotropy=4;return tex;
}
function makeCanvasTexture(){
  const canvas=document.createElement('canvas');canvas.width=256;canvas.height=512;
  const ctx=canvas.getContext('2d');ctx.fillStyle='#d8cbb0';ctx.fillRect(0,0,256,512);
  for(let i=0;i<42;i++){
    const x=(i*47)%256;ctx.strokeStyle=i%3===0?'rgba(90,75,53,.18)':'rgba(255,255,235,.18)';ctx.lineWidth=i%4===0?2:1;
    ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x+Math.sin(i)*4,512);ctx.stroke();
  }
  for(let y=32;y<512;y+=64){ctx.strokeStyle='rgba(91,69,44,.25)';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(256,y);ctx.stroke();}
  const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;tex.wrapS=THREE.RepeatWrapping;tex.wrapT=THREE.RepeatWrapping;tex.anisotropy=4;return tex;
}
const FRIENDLY_HULL_TEX=makeWoodTexture('#65432e','rgba(24,13,7,.58)','rgba(225,177,116,.48)',25);
const ENEMY_HULL_TEX=makeWoodTexture('#4d3030','rgba(18,8,9,.65)','rgba(190,113,97,.34)',25);
const DECK_TEX=makeWoodTexture('#a08056','rgba(57,37,18,.45)','rgba(255,218,162,.42)',31);
const SAIL_TEX=makeCanvasTexture();

const renderer = new THREE.WebGLRenderer({antialias:true,alpha:false});
renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.75));
renderer.setSize(window.innerWidth,window.innerHeight);
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate=true;
renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.12;
renderer.sortObjects=true;
$('sceneHost').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8baeb8);
scene.fog = new THREE.FogExp2(0x8baeb8,.00165);
const camera = new THREE.PerspectiveCamera(55,window.innerWidth/window.innerHeight,.1,1800);
const hemi = new THREE.HemisphereLight(0xe8f1ef,0x10232d,1.75); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffe8c5,3.15); sun.position.set(-110,155,-85); sun.castShadow=true; sun.shadow.mapSize.set(2048,2048); sun.shadow.camera.left=-190;sun.shadow.camera.right=190;sun.shadow.camera.top=190;sun.shadow.camera.bottom=-190;sun.shadow.bias=-.00018;scene.add(sun);
const fillLight = new THREE.DirectionalLight(0x86b9ca,.62); fillLight.position.set(90,45,75); scene.add(fillLight);

const oceanUniforms={uTime:{value:0},uSunDirection:{value:new THREE.Vector3(-.48,.82,-.31).normalize()}};
const oceanVertexShader=`
  uniform float uTime;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying float vWaveHeight;
  float oceanHeight(vec2 p,float t){
    float a=sin(dot(p,vec2(.78,.62))*.030+t*.78)*1.05;
    float b=sin(dot(p,vec2(-.48,.88))*.052-t*1.12)*.58;
    float c=sin(p.x*.115+p.y*.083+t*1.72)*.19;
    float d=sin(dot(p,vec2(.19,-.98))*.014+t*.39)*1.55;
    float e=sin(dot(p,vec2(.91,.41))*.092-t*1.94)*.105;
    return a+b+c+d+e;
  }
  void main(){
    vec4 wp=modelMatrix*vec4(position,1.0);
    vec2 p=wp.xz;
    float h=oceanHeight(p,uTime);
    float eps=1.4;
    float hx0=oceanHeight(p-vec2(eps,0.0),uTime);
    float hx1=oceanHeight(p+vec2(eps,0.0),uTime);
    float hz0=oceanHeight(p-vec2(0.0,eps),uTime);
    float hz1=oceanHeight(p+vec2(0.0,eps),uTime);
    wp.y+=h;
    vWorldPos=wp.xyz;
    vWorldNormal=normalize(vec3(hx0-hx1,2.0*eps,hz0-hz1));
    vWaveHeight=h;
    gl_Position=projectionMatrix*viewMatrix*wp;
  }
`;
const oceanFragmentShader=`
  #include <common>
  #include <tonemapping_pars_fragment>
  #include <colorspace_pars_fragment>
  uniform float uTime;
  uniform vec3 uSunDirection;
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying float vWaveHeight;
  float hash21(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  void main(){
    vec3 N=normalize(vWorldNormal);
    vec3 V=normalize(cameraPosition-vWorldPos);
    vec3 L=normalize(uSunDirection);
    float ndl=max(dot(N,L),0.0);
    float slope=1.0-clamp(N.y,0.0,1.0);
    vec3 deep=vec3(.012,.075,.105);
    vec3 body=vec3(.018,.145,.185);
    vec3 crest=vec3(.075,.255,.285);
    float waveShade=clamp(.34+vWaveHeight*.105+slope*.82,0.0,1.0);
    vec3 water=mix(deep,body,waveShade);
    water=mix(water,crest,smoothstep(.31,.78,slope)*.44);
    float fresnel=pow(1.0-max(dot(N,V),0.0),3.2);
    vec3 skyReflection=mix(vec3(.22,.36,.40),vec3(.62,.70,.70),clamp(V.y*.7+.42,0.0,1.0));
    water=mix(water,skyReflection,fresnel*.48);
    vec3 H=normalize(L+V);
    float spec=pow(max(dot(N,H),0.0),112.0)*1.65+pow(max(dot(N,H),0.0),28.0)*.14;
    float shimmer=sin(vWorldPos.x*.038+uTime*.72)*sin(vWorldPos.z*.047-uTime*.58);
    float glitter=smoothstep(.84,.99,shimmer+ndl*.18)*.18;
    float foamNoise=hash21(floor(vWorldPos.xz*.22+uTime*.035));
    float crestMask=smoothstep(.72,1.42,vWaveHeight+slope*1.15+foamNoise*.12);
    float foam=crestMask*(.20+.22*max(0.0,shimmer));
    vec3 color=water*(.68+ndl*.35)+vec3(1.0,.86,.65)*(spec+glitter);
    color=mix(color,vec3(.74,.83,.82),foam*.58);
    float distanceToCamera=distance(cameraPosition,vWorldPos);
    float haze=smoothstep(360.0,980.0,distanceToCamera);
    color=mix(color,vec3(.48,.62,.65),haze*.83);
    gl_FragColor=vec4(color,1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
const seaGeo = new THREE.PlaneGeometry(1900,1900,180,180);
seaGeo.rotateX(-Math.PI/2);
const seaMat=new THREE.ShaderMaterial({uniforms:oceanUniforms,vertexShader:oceanVertexShader,fragmentShader:oceanFragmentShader,side:THREE.DoubleSide});
const sea=new THREE.Mesh(seaGeo,seaMat);sea.position.y=-.8;sea.receiveShadow=true;scene.add(sea);

// Atmospheric sky gradient adds a warm horizon and darker upper sky.
const horizon=new THREE.Mesh(new THREE.SphereGeometry(1050,48,32),new THREE.ShaderMaterial({
  side:THREE.BackSide,
  vertexShader:`varying vec3 vDirection;void main(){vDirection=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
  fragmentShader:`varying vec3 vDirection;void main(){float h=clamp(vDirection.y*.5+.5,0.0,1.0);vec3 low=vec3(.63,.70,.69);vec3 mid=vec3(.35,.57,.65);vec3 high=vec3(.105,.25,.36);vec3 c=mix(low,mid,smoothstep(.0,.30,h));c=mix(c,high,smoothstep(.35,.98,h));float glow=pow(max(0.0,1.0-length(vDirection-vec3(-.45,.23,-.86))),7.0);c+=vec3(.17,.13,.075)*glow;gl_FragColor=vec4(c,1.0);}`
}));
horizon.position.y=95;scene.add(horizon);
// 먼 수평선에만 보이는 얇은 구름층으로 바다와 하늘의 경계를 부드럽게 만든다.
const cloudMat = new THREE.MeshBasicMaterial({color:0xe7eeee,transparent:true,opacity:.105,depthWrite:false});
function addCloudBank(x,y,z,scale=1){
  const cloud=new THREE.Group();cloud.position.set(x,y,z);cloud.scale.setScalar(scale);
  for(let i=0;i<5;i++){const puff=new THREE.Mesh(new THREE.SphereGeometry(8+(i%3)*2,10,7),cloudMat);puff.scale.set(1.6,.32,.62);puff.position.set((i-2)*8,Math.sin(i*1.7)*1.3,Math.cos(i*1.3)*1.6);cloud.add(puff);}
  scene.add(cloud);return cloud;
}
addCloudBank(-240,78,-300,1.5);addCloudBank(260,88,-250,1.25);addCloudBank(330,72,210,1.35);addCloudBank(-340,82,180,1.55);

function makeIsland(x,z,scale=1){
  const group=new THREE.Group(); group.position.set(x,-.6,z); group.scale.setScalar(scale);
  const rockMat=new THREE.MeshStandardMaterial({color:0x4c6450,roughness:1});
  const sandMat=new THREE.MeshStandardMaterial({color:0x9f9570,roughness:1});
  const base=new THREE.Mesh(new THREE.CylinderGeometry(12,19,8,9),sandMat); base.position.y=-1; base.scale.set(1.4,.5,1); base.receiveShadow=true; group.add(base);
  const hill=new THREE.Mesh(new THREE.ConeGeometry(15,25,8),rockMat); hill.position.y=11; hill.scale.set(1.1,1,.9); hill.castShadow=true; group.add(hill);
  for(let i=0;i<5;i++){const palm=new THREE.Group();const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.25,.45,6,5),new THREE.MeshStandardMaterial({color:0x655139}));trunk.position.y=4; palm.add(trunk);for(let j=0;j<5;j++){const leaf=new THREE.Mesh(new THREE.ConeGeometry(.55,5,4),new THREE.MeshStandardMaterial({color:0x365e43}));leaf.position.y=7;leaf.rotation.z=Math.PI/2;leaf.rotation.y=j*1.25;leaf.scale.set(.5,1,1);palm.add(leaf);}palm.position.set((Math.random()-.5)*9,0,(Math.random()-.5)*9);group.add(palm);}
  scene.add(group);return group;
}
makeIsland(-155,170,1.8);makeIsland(210,280,1.35);makeIsland(175,-260,1.6);makeIsland(-280,-210,1.2);

function createShipModel(shipData, enemy=false){
  const g = new THREE.Group();
  const L = shipData.length;
  const W = shipData.width;
  const H = shipData.mast;
  const scale = Math.max(.58, W / 5.3);
  const baseHullColor = enemy ? 0x3b2525 : 0x513a2a;
  const hullMat = new THREE.MeshStandardMaterial({color:0xffffff,map:enemy?ENEMY_HULL_TEX:FRIENDLY_HULL_TEX,roughness:.88,metalness:.025});
  const upperHullMat = new THREE.MeshStandardMaterial({color:enemy?0x9b7770:0xc0a078,map:enemy?ENEMY_HULL_TEX:FRIENDLY_HULL_TEX,roughness:.9});
  const deckMats = [
    new THREE.MeshStandardMaterial({color:0xffffff,map:DECK_TEX,roughness:.94}),
    new THREE.MeshStandardMaterial({color:0xd4b487,map:DECK_TEX,roughness:.95}),
    new THREE.MeshStandardMaterial({color:0xe0c29a,map:DECK_TEX,roughness:.93})
  ];
  const darkWood = new THREE.MeshStandardMaterial({color:0x30251d, roughness:.92});
  const trimMat = new THREE.MeshStandardMaterial({color:0xb08b50, metalness:.24, roughness:.62});
  const ironMat = new THREE.MeshStandardMaterial({color:0x343a3a, metalness:.58, roughness:.52});
  const ropeMat = new THREE.MeshStandardMaterial({color:0x5c4b35, roughness:1});
  const sailMat = new THREE.MeshStandardMaterial({
    color:enemy?0x8a5550:0xf1e5c9, map:SAIL_TEX,
    roughness:.99, side:THREE.DoubleSide
  });
  const sailSeamMat = new THREE.MeshStandardMaterial({color:enemy?0x3c2525:0xb9aa8b, roughness:1});

  function addMesh(geometry, material, parent=g, position=null, rotation=null){
    const mesh = new THREE.Mesh(geometry, material);
    if(position) mesh.position.set(position.x, position.y, position.z);
    if(rotation) mesh.rotation.set(rotation.x, rotation.y, rotation.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  function addLine(points, material=ropeMat, radius=0){
    const curve = new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(p[0],p[1],p[2])));
    if(radius>0){
      const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, Math.max(8, points.length*5), radius, 5, false), material);
      mesh.castShadow = true; g.add(mesh); return mesh;
    }
    const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(18)), new THREE.LineBasicMaterial({color:material.color, transparent:true, opacity:.82}));
    g.add(line); return line;
  }
  function widthAt(t){
    if(t < .18) return .58 + .40*(t/.18);
    if(t < .62) return .98 - .05*((t-.18)/.44);
    return .93*Math.pow(Math.max(0,(1-t)/.38),.82);
  }
  function hullY(t, y){
    const bowLift = Math.pow(Math.max(0,(t-.72)/.28),1.35)*.5;
    const sternLift = Math.pow(Math.max(0,(.18-t)/.18),1.2)*.22;
    return y + bowLift + sternLift;
  }

  // A tapered wooden hull, built from longitudinal stations rather than a cylinder.
  const rings = [
    [-1.00,1.10],[-.94,.57],[-.72,.02],[-.43,-.53],[0,-.78],
    [.43,-.53],[.72,.02],[.94,.57],[1.00,1.10]
  ];
  const stationCount = 34;
  const vertices = [];
  const hullUvs = [];
  const indices = [];
  for(let i=0;i<=stationCount;i++){
    const t=i/stationCount;
    const z=-L*.5 + t*L;
    const beam=widthAt(t)*W*.5;
    for(const [xN,yN] of rings){
      vertices.push(xN*beam, hullY(t,yN*scale), z);
      hullUvs.push((xN+1)*.5,t*2.0);
    }
  }
  for(let i=0;i<stationCount;i++){
    for(let j=0;j<rings.length-1;j++){
      const a=i*rings.length+j, b=(i+1)*rings.length+j;
      indices.push(a,b,a+1, b,b+1,a+1);
    }
  }
  const hullGeo = new THREE.BufferGeometry();
  hullGeo.setAttribute('position', new THREE.Float32BufferAttribute(vertices,3));
  hullGeo.setAttribute('uv',new THREE.Float32BufferAttribute(hullUvs,2));
  hullGeo.setIndex(indices);
  hullGeo.computeVertexNormals();
  addMesh(hullGeo,hullMat);

  // Upper wale and fine plank seams follow the curved hull profile.
  for(let side of [-1,1]){
    for(let row=0;row<4;row++){
      const pts=[];
      const yLevel=.82-row*.27;
      for(let i=1;i<stationCount;i++){
        const t=i/stationCount;
        const beam=widthAt(t)*W*.5;
        const yN=yLevel;
        const x=side*beam*(row===0?.96:row===1?.91:row===2?.83:.72);
        pts.push([x,hullY(t,yN*scale),-L*.5+t*L]);
      }
      addLine(pts,row===0?trimMat:darkWood, row===0?.035*scale:.012*scale);
    }
  }

  // Deck surface and individual planks.
  const deckVertices=[];
  const deckUvs=[];
  const deckIndices=[];
  const deckRows=28;
  for(let i=0;i<=deckRows;i++){
    const t=i/deckRows;
    const z=-L*.46+t*L*.91;
    const half=widthAt(t)*W*.5*.91;
    const y=1.12*scale + Math.pow(Math.abs(t-.5)*2,3)*.13*scale;
    deckVertices.push(-half,y,z, half,y,z);
    deckUvs.push(0,t*3,1,t*3);
    if(i<deckRows){const a=i*2;deckIndices.push(a,a+2,a+1,a+1,a+2,a+3);}
  }
  const deckGeo=new THREE.BufferGeometry();
  deckGeo.setAttribute('position',new THREE.Float32BufferAttribute(deckVertices,3));
  deckGeo.setAttribute('uv',new THREE.Float32BufferAttribute(deckUvs,2));
  deckGeo.setIndex(deckIndices); deckGeo.computeVertexNormals();
  addMesh(deckGeo,deckMats[0]);
  for(let i=0;i<19;i++){
    const t=.06+i*.88/18;
    const z=-L*.45+t*L*.9;
    const half=widthAt(t)*W*.5*.9;
    const plank=addMesh(new THREE.BoxGeometry(Math.max(.2,half*2),.025*scale,Math.max(.12,L*.9/19)),deckMats[i%3]);
    plank.position.set(0,1.145*scale,z);
  }

  // Keel and stern transom give the ship a recognizable deep-water silhouette.
  const keel=addMesh(new THREE.BoxGeometry(.26*scale,.36*scale,L*.78),darkWood);
  keel.position.set(0,-.68*scale,-L*.02);
  const stern=addMesh(new THREE.BoxGeometry(W*.63,1.7*scale,.38*scale),upperHullMat);
  stern.position.set(0,1.45*scale,-L*.425);
  const sternCap=addMesh(new THREE.BoxGeometry(W*.69,.16*scale,.5*scale),trimMat);
  sternCap.position.set(0,2.31*scale,-L*.425);

  // Raised quarterdeck and forecastle, with wood trim and cabin windows.
  const quarter=addMesh(new THREE.BoxGeometry(W*.62,.28*scale,L*.23),deckMats[1]);
  quarter.position.set(0,1.42*scale,-L*.285);
  const quarterFront=addMesh(new THREE.BoxGeometry(W*.56,.9*scale,.18*scale),upperHullMat);
  quarterFront.position.set(0,1.86*scale,-L*.37);
  const forecastle=addMesh(new THREE.BoxGeometry(W*.48,.22*scale,L*.13),deckMats[1]);
  forecastle.position.set(0,1.35*scale,L*.34);
  const cabin=addMesh(new THREE.BoxGeometry(W*.34,.72*scale,L*.14),upperHullMat);
  cabin.position.set(0,1.82*scale,-L*.31);
  const cabinRoof=addMesh(new THREE.BoxGeometry(W*.39,.12*scale,L*.16),darkWood);
  cabinRoof.position.set(0,2.24*scale,-L*.31);

  // Stern gallery windows and decorative framing.
  const windowMat=new THREE.MeshStandardMaterial({color:0x182c31,metalness:.12,roughness:.42});
  for(let i=-1;i<=1;i++){
    const wx=i*W*.17;
    const frame=addMesh(new THREE.BoxGeometry(W*.105,.32*scale,.07*scale),trimMat);
    frame.position.set(wx,1.93*scale,-L*.438);
    const glass=addMesh(new THREE.BoxGeometry(W*.072,.23*scale,.075*scale),windowMat);
    glass.position.set(wx,1.93*scale,-L*.447);
  }
  addMesh(new THREE.BoxGeometry(W*.7,.07*scale,.12*scale),trimMat).position.set(0,1.55*scale,-L*.46);

  // Decorative bow stem, bowsprit and carved gold-colored prow ornament.
  const stem=addMesh(new THREE.BoxGeometry(.18*scale,1.0*scale,.22*scale),trimMat);
  stem.position.set(0,1.2*scale,L*.475);
  const bowsprit=addMesh(new THREE.CylinderGeometry(.12*scale,.19*scale,L*.31,8),darkWood);
  bowsprit.rotation.x=Math.PI/2;
  bowsprit.position.set(0,2.02*scale,L*.58);
  const prowOrnament=addMesh(new THREE.SphereGeometry(.23*scale,8,6),trimMat);
  prowOrnament.position.set(0,1.48*scale,L*.49);

  // Rudder and stern post.
  const rudder=addMesh(new THREE.BoxGeometry(.18*scale,1.2*scale,.28*scale),darkWood);
  rudder.position.set(0,-.28*scale,-L*.49);
  const rudderTrim=addMesh(new THREE.BoxGeometry(.21*scale,.12*scale,.32*scale),ironMat);
  rudderTrim.position.set(0,-.74*scale,-L*.49);

  // Railings with upright stanchions and continuous top rails.
  for(const side of [-1,1]){
    const railPoints=[];
    const postCount=Math.max(8,Math.round(L*.72));
    for(let i=0;i<=postCount;i++){
      const t=.12+i*.76/postCount;
      const z=-L*.5+t*L;
      const x=side*widthAt(t)*W*.5*.88;
      const y=1.42*scale;
      railPoints.push([x,y+.42*scale,z]);
      if(i%1===0){
        const post=addMesh(new THREE.BoxGeometry(.055*scale,.48*scale,.055*scale),trimMat);
        post.position.set(x,y+.2*scale,z);
      }
    }
    addLine(railPoints,trimMat,.045*scale);
    const lower=[];
    for(let i=0;i<=postCount;i++){
      const t=.12+i*.76/postCount;
      lower.push([side*widthAt(t)*W*.5*.88,1.52*scale,-L*.5+t*L]);
    }
    addLine(lower,ropeMat,.018*scale);
  }

  // Masts are staggered in size; larger ships receive more masts.
  const mastCount=L>=38?5:L>=25?4:L>=16?3:2;
  const mastData=[];
  for(let i=0;i<mastCount;i++){
    const t=mastCount===1?.5:.12+i*.76/(mastCount-1);
    const z=-L*.5+t*L;
    const mainFactor=(i===Math.floor(mastCount/2))?1:(i===0?.72:i===mastCount-1?.78:.88);
    const mh=H*mainFactor;
    const baseY=1.38*scale;
    const mast=addMesh(new THREE.CylinderGeometry(.105*scale,.22*scale,mh,9),darkWood);
    mast.position.set(0,baseY+mh*.5,z);
    const mastFoot=addMesh(new THREE.CylinderGeometry(.28*scale,.34*scale,.32*scale,9),trimMat);
    mastFoot.position.set(0,baseY+.12*scale,z);

    const yards=[];
    const yardLevels=[.42,.68,.88];
    for(let j=0;j<yardLevels.length;j++){
      const f=yardLevels[j];
      const yardWidth=W*(j===0?1.18:j===1?.92:.66);
      const yard=addMesh(new THREE.CylinderGeometry(.055*scale,.075*scale,yardWidth,7),darkWood);
      yard.rotation.z=Math.PI/2;
      yard.position.set(0,baseY+mh*f,z);
      yards.push({y:baseY+mh*f,width:yardWidth});
    }
    // Small mast platforms make the rigging read clearly from the deck camera.
    if(mh>H*.7){
      const crow=addMesh(new THREE.CylinderGeometry(.48*scale,.55*scale,.09*scale,8),darkWood);
      crow.position.set(0,baseY+mh*.73,z);
      for(let k=0;k<6;k++){
        const a=k*Math.PI/3;
        const brace=addMesh(new THREE.BoxGeometry(.035*scale,.34*scale,.035*scale),trimMat);
        brace.position.set(Math.cos(a)*.38*scale,baseY+mh*.58,z+Math.sin(a)*.38*scale);
      }
    }
    mastData.push({z,baseY,mh,yards});

    // Main square sail and upper sail, both curved like cloth under wind.
    function makeSail(width,height,bottomY,depth){
      const cols=8, rows=8, pos=[], uvs=[], idx=[];
      for(let r=0;r<=rows;r++){
        const v=r/rows;
        for(let c=0;c<=cols;c++){
          const u=c/cols;
          const taper=.74+.26*(1-v);
          const x=(u-.5)*width*taper;
          const y=bottomY+v*height;
          const billow=Math.sin(Math.PI*u)*Math.sin(Math.PI*v)*depth;
          pos.push(x,y,z+billow);uvs.push(u,1-v);
        }
      }
      for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){
        const a=r*(cols+1)+c,b=a+cols+1;
        idx.push(a,b,a+1,b,b+1,a+1);
      }
      const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));geo.setIndex(idx);geo.computeVertexNormals();
      const mesh=addMesh(geo,sailMat);mesh.castShadow=true;
      // Fine panel seams, not just a flat rectangular sheet.
      for(let seam=1;seam<5;seam++){
        const u=seam/5, seamPts=[];
        for(let r=0;r<=8;r++){
          const v=r/8, taper=.74+.26*v;
          seamPts.push([(u-.5)*width*taper,bottomY+v*height,z+Math.sin(Math.PI*u)*Math.sin(Math.PI*v)*depth+.008]);
        }
        addLine(seamPts,sailSeamMat,.008*scale);
      }
      return mesh;
    }
    const lowerY=baseY+mh*.25;
    const lowerH=mh*.34;
    makeSail(W*(i===Math.floor(mastCount/2)?1.03:.9),lowerH,lowerY,.38*scale);
    makeSail(W*.58,mh*.16,baseY+mh*.71,.22*scale);
    // Thin vertical mast stay at each sail edge.
    addLine([[-W*.03,baseY+mh*.25,z],[0,baseY+mh*.98,z]],ropeMat,.018*scale);
  }

  // Standing rigging: stays and paired shrouds from mastheads to the hull edge.
  for(let i=0;i<mastData.length;i++){
    const m=mastData[i];
    const topY=m.baseY+m.mh*.98;
    const bowZ=L*.47, sternZ=-L*.45;
    addLine([[0,topY,m.z],[0,1.55*scale,bowZ]],ropeMat,.018*scale);
    addLine([[0,topY,m.z],[0,1.55*scale,sternZ]],ropeMat,.018*scale);
    for(const side of [-1,1]){
      const sideX=side*W*.43;
      addLine([[0,topY,m.z],[sideX,1.45*scale,m.z-L*.10]],ropeMat,.019*scale);
      addLine([[0,topY*.86,m.z],[sideX,1.45*scale,m.z+L*.10]],ropeMat,.016*scale);
    }
  }

  // Small stern lanterns and deck fittings add scale without cluttering the silhouette.
  for(const side of [-1,1]){
    const lantern=addMesh(new THREE.BoxGeometry(.22*scale,.32*scale,.22*scale),ironMat);
    lantern.position.set(side*W*.31,2.25*scale,-L*.445);
    const glow=addMesh(new THREE.BoxGeometry(.13*scale,.18*scale,.12*scale),new THREE.MeshStandardMaterial({color:0xe3b76b,emissive:0x6b3b12,emissiveIntensity:.35}));
    glow.position.set(side*W*.31,2.25*scale,-L*.46);
  }
  const capstan=addMesh(new THREE.CylinderGeometry(.22*scale,.26*scale,.36*scale,9),darkWood);
  capstan.position.set(0,1.36*scale,L*.08);
  for(let i=0;i<4;i++){
    const handle=addMesh(new THREE.BoxGeometry(.62*scale,.045*scale,.06*scale),trimMat);
    handle.position.set(0,1.55*scale,L*.08);
    handle.rotation.y=i*Math.PI/2;
  }

  // 함포 배치: 좌현·우현에 다수, 선수·선미에는 소수의 포문을 둔다.
  const cannonRecords=[];
  const gunMetal=new THREE.MeshStandardMaterial({color:enemy?0x343331:0x46443d,metalness:.62,roughness:.48});
  const gunPortMat=new THREE.MeshStandardMaterial({color:0x171b1b,roughness:1});
  const barrelLength=Math.max(.62,scale*.94);
  const sideGunCount=clamp(Math.round(L/2.35),4,18);
  const endGunCount=L>=36?3:(L>=22?2:1);
  function addCannon(localX,localY,localZ,direction,group,arc){
    const mount=new THREE.Group();
    mount.position.set(localX,localY,localZ);
    const angle=Math.atan2(direction.x,direction.z);
    mount.rotation.y=angle;
    const barrel=addMesh(new THREE.CylinderGeometry(.105*scale,.145*scale,barrelLength,8),gunMetal,mount,new THREE.Vector3(0,0,barrelLength*.18),new THREE.Vector3(Math.PI/2,0,0));
    barrel.castShadow=true;
    const muzzle=addMesh(new THREE.TorusGeometry(.115*scale,.026*scale,5,9),trimMat,mount,new THREE.Vector3(0,0,barrelLength*.64),new THREE.Vector3(0,0,0));
    muzzle.castShadow=false;
    g.add(mount);
    cannonRecords.push({position:new THREE.Vector3(localX,localY,localZ),direction:direction.clone(),group,angle,arc});
  }
  for(const side of [-1,1]){
    for(let i=0;i<sideGunCount;i++){
      const t=.23+(i/Math.max(1,sideGunCount-1))*.54;
      const z=-L*.5+t*L;
      const beam=widthAt(t)*W*.5;
      const x=side*(beam*.93);
      const y=.58*scale;
      // 검은 포문 테두리와 바깥으로 돌출된 포신
      const port=addMesh(new THREE.BoxGeometry(.11*scale,.30*scale,.42*scale),gunPortMat);
      port.position.set(side*(beam*.985),y,z);
      addCannon(x,y,z,new THREE.Vector3(side,0,0),side<0?'port':'starboard',Math.PI*.30);
    }
  }
  for(let i=0;i<endGunCount;i++){
    const spread=(i-(endGunCount-1)/2)*W*.10;
    addCannon(spread,.68*scale,L*.405,new THREE.Vector3(0,0,1),'bow',Math.PI*.155);
    addCannon(spread,.68*scale,-L*.405,new THREE.Vector3(0,0,-1),'stern',Math.PI*.155);
  }

  // A small cloth pennant on the tallest mast.
  const flagMast=mastData[Math.floor(mastData.length/2)] || mastData[0];
  const flagGeo=new THREE.BufferGeometry();
  flagGeo.setAttribute('position',new THREE.Float32BufferAttribute([
    0,flagMast.baseY+flagMast.mh*1.02,flagMast.z,
    W*.38,flagMast.baseY+flagMast.mh*.98,flagMast.z,
    W*.29,flagMast.baseY+flagMast.mh*.90,flagMast.z
  ],3));
  flagGeo.setIndex([0,1,2]);flagGeo.computeVertexNormals();
  addMesh(flagGeo,new THREE.MeshStandardMaterial({color:enemy?0x9b3d3d:0xb99a5b,side:THREE.DoubleSide,roughness:.9}));

  const proceduralArt=[...g.children];
  const spriteMaterial=new THREE.SpriteMaterial({
    map:shipSpriteTexture,
    transparent:true,
    alphaTest:.025,
    depthWrite:false,
    color:enemy?0xc9a39d:0xffffff,
    rotation:Math.PI/2
  });
  const artSprite=new THREE.Sprite(spriteMaterial);
  const spriteHeight=Math.max(17,H*2.0);
  artSprite.scale.set(spriteHeight*.83,spriteHeight,1);
  artSprite.position.set(0,H*.98,0);
  artSprite.visible=shipSpriteReady;
  if(shipSpriteReady) proceduralArt.forEach(child=>child.visible=false);
  g.add(artSprite);
  g.userData={length:L,width:W,mast:H,modelStyle:'cinematic-2.5d-age-of-sail',cannons:cannonRecords,artSprite,proceduralArt};
  return g;
}

function attachWake(shipGroup, shipData){
  const L=shipData.length,W=shipData.width;
  const wakeMat=new THREE.MeshBasicMaterial({color:0xeaf7f5,transparent:true,opacity:.22,depthWrite:false,side:THREE.DoubleSide});
  const positions=[
    0,-.58,-L*.46, -W*.28,-.62,-L*.52, -W*1.25,-.72,-L*2.65,
    0,-.75,-L*2.92, W*1.25,-.72,-L*2.65, W*.28,-.62,-L*.52
  ];
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geo.setIndex([0,1,2,0,2,3,0,3,4,0,4,5]);geo.computeVertexNormals();
  const foam=new THREE.Mesh(geo,wakeMat);foam.renderOrder=1;shipGroup.add(foam);
  const lineMat=new THREE.LineBasicMaterial({color:0xf2fbf7,transparent:true,opacity:.32});
  const left=new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-W*.22,-.51,-L*.48),new THREE.Vector3(-W*.62,-.55,-L*1.15),new THREE.Vector3(-W*1.18,-.6,-L*2.65)]),lineMat);
  const right=new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(W*.22,-.51,-L*.48),new THREE.Vector3(W*.62,-.55,-L*1.15),new THREE.Vector3(W*1.18,-.6,-L*2.65)]),lineMat);
  shipGroup.add(left,right);
  shipGroup.userData.wake={foam,left,right};
}

let player = createShipModel(state.ship,false);player.position.set(0,0,0);attachWake(player,state.ship);scene.add(player);
const enemyData={id:'enemy-frigate',name:'해적 프리깃',speed:13,cargo:400,armor:24,hp:700,shipDamage:80,crewDamage:55,ammo:75,crew:38,length:18,width:5.4,mast:13};
let enemy=createShipModel(enemyData,true);attachWake(enemy,enemyData);enemy.position.set(0,0,92);enemy.rotation.y=Math.PI;scene.add(enemy);

// 준비 화면 전용 3D 미리보기: 실제 항해 함선과 동일한 절차형 모델을 재사용한다.
const previewHost=$('shipPreview3D');
const previewScene=new THREE.Scene();
previewScene.background=new THREE.Color(0x102d3b);
const previewCamera=new THREE.PerspectiveCamera(38,1,.1,500);
previewScene.add(new THREE.HemisphereLight(0xe1f0ed,0x20313a,2.2));
const previewSun=new THREE.DirectionalLight(0xffe3bd,2.6);previewSun.position.set(-24,38,-28);previewScene.add(previewSun);
const previewWaterGeo=new THREE.PlaneGeometry(150,150,72,72);previewWaterGeo.rotateX(-Math.PI/2);
const previewOceanUniforms={uTime:{value:0},uSunDirection:{value:new THREE.Vector3(-.48,.82,-.31).normalize()}};
const previewWaterMat=new THREE.ShaderMaterial({uniforms:previewOceanUniforms,vertexShader:oceanVertexShader,fragmentShader:oceanFragmentShader,side:THREE.DoubleSide});
const previewWater=new THREE.Mesh(previewWaterGeo,previewWaterMat);
previewWater.position.y=-.95;previewScene.add(previewWater);
const previewRenderer=new THREE.WebGLRenderer({antialias:true,alpha:false});
previewRenderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.2));
previewRenderer.setSize(Math.max(1,previewHost.clientWidth),Math.max(1,previewHost.clientHeight));
previewRenderer.outputColorSpace=THREE.SRGBColorSpace;previewRenderer.toneMapping=THREE.ACESFilmicToneMapping;previewRenderer.toneMappingExposure=1.2;
previewHost.appendChild(previewRenderer.domElement);
let previewShip=null;
function disposePreviewObject(object){
  object.traverse(child=>{
    if(child.geometry)child.geometry.dispose();
    if(child.material){if(Array.isArray(child.material))child.material.forEach(m=>m.dispose());else child.material.dispose();}
  });
}
function updateShipPreview(){
  if(previewShip){previewScene.remove(previewShip);disposePreviewObject(previewShip);}
  previewShip=createShipModel(state.ship,false);
  previewShip.rotation.y=-.48;
  previewScene.add(previewShip);
  const distance=Math.max(state.ship.length*1.75,state.ship.mast*2.0,25);
  previewCamera.position.set(distance*.78,distance*.54,-distance*1.12);
  previewCamera.lookAt(0,state.ship.mast*.2,0);
  previewCamera.aspect=Math.max(1,previewHost.clientWidth)/Math.max(1,previewHost.clientHeight);
  previewCamera.updateProjectionMatrix();
  $('previewCaption').textContent=`${state.ship.name} · 3D 함선 모형`;
}
let previewDragging=false,previewPointerX=0;
previewHost.addEventListener('pointerdown',e=>{previewDragging=true;previewPointerX=e.clientX;previewHost.setPointerCapture(e.pointerId);});
previewHost.addEventListener('pointermove',e=>{if(!previewDragging||!previewShip)return;const delta=e.clientX-previewPointerX;previewPointerX=e.clientX;previewShip.rotation.y+=delta*.012;});
previewHost.addEventListener('pointerup',()=>{previewDragging=false;});
previewHost.addEventListener('pointercancel',()=>{previewDragging=false;});
updateShipPreview();

const fortPosition=new THREE.Vector3(115,0,250);
const fortGroup=new THREE.Group();fortGroup.position.copy(fortPosition);scene.add(fortGroup);
const fortStone=new THREE.MeshStandardMaterial({color:0x817c70,roughness:.98});
const fortStoneLight=new THREE.MeshStandardMaterial({color:0xa69b83,roughness:.95});
const fortRoofMat=new THREE.MeshStandardMaterial({color:0x51443a,roughness:.9});
const fortWood=new THREE.MeshStandardMaterial({color:0x60442e,roughness:.92});
const fortTrim=new THREE.MeshStandardMaterial({color:0xb49359,metalness:.12,roughness:.72});
// 바위섬과 해안 경사면
const fortIsland=new THREE.Mesh(new THREE.CylinderGeometry(23,34,11,20),new THREE.MeshStandardMaterial({color:0x6c6d5d,roughness:1}));
fortIsland.position.y=-4.4;fortIsland.scale.set(1.18,1,1.12);fortIsland.receiveShadow=true;fortGroup.add(fortIsland);
const fortCliff=new THREE.Mesh(new THREE.ConeGeometry(26,17,18),new THREE.MeshStandardMaterial({color:0x596656,roughness:1}));
fortCliff.position.set(0,6,0);fortCliff.scale.set(1.1,1,.96);fortCliff.castShadow=true;fortGroup.add(fortCliff);
// 성벽 기단과 둥근 외벽
const fortBase=new THREE.Mesh(new THREE.CylinderGeometry(17,19,10,24),fortStone);fortBase.position.y=13;fortBase.castShadow=true;fortGroup.add(fortBase);
const fortWall=new THREE.Mesh(new THREE.CylinderGeometry(15.7,16.5,7,24,1,true),fortStoneLight);fortWall.position.y=21;fortGroup.add(fortWall);
const fortWalk=new THREE.Mesh(new THREE.CylinderGeometry(17,17,1.1,24),fortStoneLight);fortWalk.position.y=24.7;fortGroup.add(fortWalk);
// 원형 성벽의 흉벽과 망루
for(let i=0;i<20;i++){
  const a=i*Math.PI*2/20;
  const merlon=new THREE.Mesh(new THREE.BoxGeometry(2.0,1.8,1.6),fortStoneLight);
  merlon.position.set(Math.cos(a)*16.5,25.9,Math.sin(a)*16.5);merlon.rotation.y=-a;fortGroup.add(merlon);
}
for(let i=0;i<8;i++){
  const a=i*Math.PI/4;
  const x=Math.cos(a)*16.2,z=Math.sin(a)*16.2;
  const tower=new THREE.Mesh(new THREE.CylinderGeometry(3.2,3.8,12,12),fortStoneLight);tower.position.set(x,28,z);tower.castShadow=true;fortGroup.add(tower);
  const roof=new THREE.Mesh(new THREE.ConeGeometry(3.6,5,12),fortRoofMat);roof.position.set(x,36.5,z);fortGroup.add(roof);
  const roofTip=new THREE.Mesh(new THREE.SphereGeometry(.42,8,6),fortTrim);roofTip.position.set(x,39.1,z);fortGroup.add(roofTip);
}
// 중앙 창고와 무역관
const keep=new THREE.Mesh(new THREE.BoxGeometry(12,12,10),fortStoneLight);keep.position.set(0,30,0);keep.castShadow=true;fortGroup.add(keep);
const keepRoof=new THREE.Mesh(new THREE.ConeGeometry(9,5,4),fortRoofMat);keepRoof.position.set(0,38.5,0);keepRoof.rotation.y=Math.PI/4;fortGroup.add(keepRoof);
for(let i=-1;i<=1;i++){
  const windowMesh=new THREE.Mesh(new THREE.BoxGeometry(1.4,2.3,.22),fortRoofMat);windowMesh.position.set(i*3.4,30.5,5.12);fortGroup.add(windowMesh);
}
// 해안으로 이어지는 목재 부두와 창고 두 채
const pier=new THREE.Mesh(new THREE.BoxGeometry(8,1.1,25),fortWood);pier.position.set(0,1,-34);fortGroup.add(pier);
for(let i=0;i<6;i++){
  const post=new THREE.Mesh(new THREE.CylinderGeometry(.32,.4,4,7),fortWood);post.position.set(i%2?3.3:-3.3,-.2,-25-i*3.5);fortGroup.add(post);
}
for(let i=0;i<2;i++){
  const warehouse=new THREE.Group();warehouse.position.set(i===0?-10:10,0,-8);
  const body=new THREE.Mesh(new THREE.BoxGeometry(8,6,7),fortWood);body.position.y=3;warehouse.add(body);
  const roof=new THREE.Mesh(new THREE.ConeGeometry(6.3,3.5,4),fortRoofMat);roof.position.y=7.7;roof.rotation.y=Math.PI/4;warehouse.add(roof);
  fortGroup.add(warehouse);
}
const flagPole=new THREE.Mesh(new THREE.CylinderGeometry(.12,.16,13,7),fortWood);flagPole.position.set(0,48,0);fortGroup.add(flagPole);
const fortFlag=new THREE.Mesh(new THREE.PlaneGeometry(6,3.4),new THREE.MeshStandardMaterial({color:0x7d3430,side:THREE.DoubleSide,roughness:.9}));fortFlag.position.set(2.8,51.6,0);fortFlag.rotation.y=-.12;fortGroup.add(fortFlag);

const cannonballs=[];
const ballGeo=new THREE.SphereGeometry(.42,8,8);
const playerBallMat=new THREE.MeshStandardMaterial({color:0x191b1b,roughness:.75});
const enemyBallMat=new THREE.MeshStandardMaterial({color:0x261d1c,roughness:.8});
function fireBall(from,target,owner,damage){
  const ball=new THREE.Mesh(ballGeo,owner==='player'?playerBallMat:enemyBallMat);ball.castShadow=true;ball.position.copy(from);scene.add(ball);
  const dir=target.clone().sub(from).normalize();
  cannonballs.push({mesh:ball,dir,owner,damage,speed:owner==='player'?70:48,life:5});
}
function normalizeAngle(angle){while(angle>Math.PI)angle-=Math.PI*2;while(angle<-Math.PI)angle+=Math.PI*2;return angle;}
function getEligibleCannons(shipGroup,target){
  const cannons=shipGroup?.userData?.cannons||[];
  const localTarget=target.clone().sub(shipGroup.position).applyAxisAngle(new THREE.Vector3(0,1,0),-shipGroup.rotation.y);
  const targetAngle=Math.atan2(localTarget.x,localTarget.z);
  return cannons.filter(c=>Math.abs(normalizeAngle(targetAngle-c.angle))<=c.arc);
}
function cannonGroupLabel(group){return ({port:'좌현',starboard:'우현',bow:'전방',stern:'후방'})[group]||'함포';}
function cannonDamagePerGun(shipData,cannon,allCannons){
  const sameGroup=allCannons.filter(c=>c.group===cannon.group).length||1;
  const groupShare=(cannon.group==='port'||cannon.group==='starboard')?.78:.22;
  return shipData.shipDamage*groupShare/sameGroup;
}
function updateCannonReadout(){
  const all=player.userData.cannons||[];
  const ready=state.enemyAlive?getEligibleCannons(player,enemy.position):[];
  $('readyCannons').textContent=`${ready.length} / ${all.length}문`;
  if(ready.length){
    const groups=[...new Set(ready.map(c=>cannonGroupLabel(c.group)))];
    $('gunArcText').textContent=`${groups.join(' · ')} 포문 사격 가능 · Space`;
  }else if(state.enemyAlive){
    const local=enemy.position.clone().sub(player.position).applyAxisAngle(new THREE.Vector3(0,1,0),-player.rotation.y);
    const angle=Math.atan2(local.x,local.z);
    const direction=Math.abs(angle)<Math.PI*.5?(Math.abs(angle)<Math.PI*.25?'전방':'선수 측면'):(Math.abs(angle)>Math.PI*.75?'후방':'선미 측면');
    $('gunArcText').textContent=`적 함선이 현재 ${direction} 포문 화각 밖에 있다`;
  }else $('gunArcText').textContent='사격 가능한 적 함선이 없다';
}
function fireShipVolley(shipGroup,shipData,target,owner,multiplier=1,availableAmmo=Infinity){
  const all=shipGroup.userData.cannons||[];
  const eligible=getEligibleCannons(shipGroup,target);
  if(!eligible.length)return {fired:0,eligible:0};
  const count=Math.min(eligible.length,Math.max(0,availableAmmo));
  const selected=eligible.slice(0,count);
  for(const cannon of selected){
    const origin=shipGroup.localToWorld(cannon.position.clone()).add(new THREE.Vector3(0,.18,0));
    const aim=target.clone().add(new THREE.Vector3((Math.random()-.5)*2.6,1+(Math.random()-.5)*1.0,(Math.random()-.5)*2.6));
    const damage=cannonDamagePerGun(shipData,cannon,all)*multiplier;
    fireBall(origin,aim,owner,damage);
  }
  return {fired:selected.length,eligible:eligible.length,group:selected[0]?.group||null};
}

const clock=new THREE.Clock();
let toastTimer=0;
function toast(message){$('toast').textContent=message;$('toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),2200);}
function saveProgress() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      gold: state.gold,
      unlockedShipIds: state.unlockedShipIds,
      selectedShipId: state.ship.id
    }));
  } catch (error) {
    console.warn('진행도를 브라우저에 저장하지 못했습니다.', error);
  }
}
function isShipUnlocked(shipId) { return state.unlockedShipIds.includes(shipId); }
function renderShipOptions() {
  const select = $('shipSelect');
  select.innerHTML = '';
  SHIPS.filter(ship => isShipUnlocked(ship.id)).forEach(ship => {
    const option = document.createElement('option');
    option.value = ship.id;
    option.textContent = ship.name + (ship.id === 'gods-servant' ? ' · 특별 함선' : ship.tier === '특수' ? ' · 한국 특수 함선' : ` · ${ship.tier}등급`);
    select.appendChild(option);
  });
  select.value = state.ship.id;
}
function renderUnlockPanel() {
  $('goldAmount').textContent = fmt(state.gold);
  const nextId = MAIN_SHIP_ORDER.find(id => !isShipUnlocked(id));
  const nextShip = nextId ? SHIPS.find(ship => ship.id === nextId) : null;
  const unlockedMainCount = MAIN_SHIP_ORDER.filter(isShipUnlocked).length;
  $('unlockProgressText').textContent = `기본 함선 ${unlockedMainCount} / ${MAIN_SHIP_ORDER.length}종 해금`;
  const nextButton = $('unlockNextButton');
  if (nextShip) {
    const cost = nextShip.cost || 0;
    $('unlockNextText').textContent = `다음 함선: ${nextShip.name} · ${nextShip.desc}`;
    nextButton.textContent = cost > 0 ? `영구 해금 · ${fmt(cost)} 금화` : '영구 해금 · 무료';
    nextButton.disabled = state.gold < cost;
    nextButton.dataset.shipId = nextShip.id;
    nextButton.classList.remove('complete');
  } else {
    $('unlockNextText').textContent = '기본 함선 10종을 모두 해금했다.';
    nextButton.textContent = '기본 함선 해금 완료';
    nextButton.disabled = true;
    nextButton.dataset.shipId = '';
    nextButton.classList.add('complete');
  }

  const specialHost = $('specialUnlocks');
  specialHost.innerHTML = '';
  for (const shipId of ['turtle', 'panokseon']) {
    const ship = SHIPS.find(item => item.id === shipId);
    const rule = SPECIAL_SHIP_RULES[shipId];
    const unlocked = isShipUnlocked(shipId);
    const requirementMet = isShipUnlocked(rule.prerequisite);
    const card = document.createElement('div');
    card.className = 'special-unlock-row';
    const copy = document.createElement('div');
    copy.className = 'special-unlock-copy';
    const title = document.createElement('strong');
    title.textContent = ship.name;
    const description = document.createElement('small');
    description.textContent = unlocked ? '영구 보유 · 언제든 선택 가능' : `${rule.label} · ${fmt(ship.cost)} 금화`;
    copy.append(title, description);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'ui-button secondary unlock-special-button';
    button.textContent = unlocked ? '해금 완료' : '해금';
    button.disabled = unlocked || !requirementMet || state.gold < ship.cost;
    button.addEventListener('click', () => unlockShip(ship.id));
    card.append(copy, button);
    specialHost.appendChild(card);
  }
}
function unlockShip(shipId) {
  const ship = SHIPS.find(item => item.id === shipId);
  if (!ship || isShipUnlocked(shipId)) return;
  const isMainShip = MAIN_SHIP_ORDER.includes(shipId);
  if (isMainShip) {
    const expectedNext = MAIN_SHIP_ORDER.find(id => !isShipUnlocked(id));
    if (expectedNext !== shipId) {
      toast('함선은 정해진 순서대로 해금해야 한다.');
      return;
    }
  } else {
    const rule = SPECIAL_SHIP_RULES[shipId];
    if (!rule || !isShipUnlocked(rule.prerequisite)) {
      toast('아직 이 특수 함선을 해금할 조건이 갖춰지지 않았다.');
      return;
    }
  }
  const cost = ship.cost || 0;
  if (state.gold < cost) {
    toast(`금화가 부족하다. ${fmt(cost - state.gold)}개가 더 필요하다.`);
    return;
  }
  state.gold -= cost;
  state.unlockedShipIds.push(shipId);
  saveProgress();
  renderShipOptions();
  setShip(shipId);
  renderUnlockPanel();
  toast(`${ship.name} 영구 해금 완료! 다음 출항부터 비용 없이 선택할 수 있다.`);
}

function getSelectedNavigators(){const count=state.ship.slots||1;return state.navigators.slice(0,count).map(i=>NAVIGATORS[i]);}
function passiveTotals(){
  const out={armor:0,damage:0,crewDamage:0,ammo:0,speed:0,repair:0,crew:0,reload:0,hull:0,damageReduction:0,cargo:0,freeShot:0,dodge:0};
  for(const n of getSelectedNavigators()){const p=n.passive;if(out[p.type]!==undefined)out[p.type]+=p.value;}
  return out;
}
function getMaxHull(){const p=passiveTotals();return state.ship.hp*(1+(p.hull||0));}
function getMaxAmmo(){const p=passiveTotals();return state.ship.ammo+(p.ammo||0);}
function getMaxCrew(){const p=passiveTotals();return state.ship.crew+(p.crew||0);}
function getBaseSpeed(){const load=state.ship.cargo?state.cargo/state.ship.cargo:1;const cargoFactor=1+.1*(1-clamp(load,0,1));const passive=1+(passiveTotals().speed||0);return state.ship.speed*cargoFactor*passive;}
function updateShipModel(){
  const old=player;const pos=old.position.clone();const rot=old.rotation.y;scene.remove(old);player=createShipModel(state.ship,false);attachWake(player,state.ship);player.position.copy(pos);player.rotation.y=rot;
  // 신의 하수인은 원드재머의 1.5배 치수(42m 대 28m)로 설계되어 있다.
  scene.add(player);state.heading=rot;
}
function updateShipSelect(){
  const ship=state.ship;$('activeShipName').textContent=ship.name;$('shipClassTag').textContent=ship.special?'특수 함선':`등급 ${ship.tier}`;
  $('previewCaption').textContent=ship.desc;
  updateShipPreview();
  const stats=[['항해속도',ship.speed],['적재량',`${fmt(ship.cargo)} t`],['장갑',ship.armor],['내구도',fmt(ship.hp)],['대함 화력',ship.shipDamage],['대인 화력',ship.crewDamage],['화약',ship.ammo],['선원 정원',ship.crew]];
  $('shipStatsList').innerHTML=stats.map(s=>`<div class="ship-stat"><span>${s[0]}</span><b>${s[1]}</b></div>`).join('');
  $('cargoRange').max=ship.cargo;$('cargoRange').value=Math.min(state.cargo,ship.cargo);state.cargo=Number($('cargoRange').value);$('cargoRange').step=Math.max(5,Math.round(ship.cargo/100));
  const slots=ship.slots||1;renderNavigatorSlots();
  $('keyLayoutNote').textContent=ship.id==='gods-servant'?'신의 하수인 전용: 1번 I / O / P · 2번 J / K / L · 3번 B / N / M · M은 스킬, Shift+M은 지도':'일반 함선: 항해사 1명 · J / K / L · M은 전체 지도';
  $('cargoAmountLabel').textContent=`${fmt(state.cargo)} / ${fmt(ship.cargo)} t`;
  $('cargoSpeedNote').textContent=`현재 적재 상태 예상 속도: ${getBaseSpeed().toFixed(1)} · 비적재 시 최대 +10%`;
}
function effectText(effect){
  const statusNames={weakened:'화력 약화',exposed:'받는 피해 증가',slowed:'항해 속도 저하',burning:'화상 지속 피해'};
  switch(effect.type){
    case 'cannonVolley': return `화각 안에 든 함포로 일제 사격 (위력 x${Number(effect.multiplier||1).toFixed(2)})`;
    case 'directDamage': return `적 함선에 대함 화력 기반 피해 (x${Number(effect.multiplier||1).toFixed(2)})`;
    case 'damageByShipPower': return `대함 화력의 ${Math.round(effect.ratio*100)}% 추가 피해`;
    case 'damageByCurrentHull': return `현재 내구도의 ${Math.round(effect.ratio*100)}% 추가 피해`;
    case 'damageByDebuffs': return `적 디버프 수에 비례한 추가 피해 (개당 ${Math.round(effect.ratio*100)}% · 최대 ${effect.cap||5}개)`;
    case 'healMaxHullPct': return `최대 내구도의 ${Math.round(effect.percent*100)}% 회복`;
    case 'restoreAmmo': return `화약 ${effect.amount}개 보충`;
    case 'restoreCrew': return `선원 ${effect.amount}명 회복`;
    case 'buff': return effect.stat==='speed'?`항해속도 x${effect.multiplier} · ${effect.duration}초`:effect.stat==='damage'?`대함 화력 x${effect.multiplier} · ${effect.duration}초`:effect.stat==='turn'?`선회력 x${effect.multiplier} · ${effect.duration}초`:effect.stat==='reload'?`재장전 시간 x${effect.multiplier} · ${effect.duration}초`:`장갑 +${effect.amount} · ${effect.duration}초`;
    case 'damageReduction': return `받는 피해 ${Math.round(effect.reduction*100)}% 감소 · ${effect.duration}초`;
    case 'dodge': return `회피 기동 · ${effect.duration}초`;
    case 'applyDebuff': return `${statusNames[effect.status]||effect.status} · ${effect.duration}초`;
    case 'damageOverTime': return `지속 피해 · ${effect.duration}초간 매 ${effect.interval}초마다 대함 화력의 ${Math.round(effect.ratio*100)}%`;
    case 'counterattackOnHit': return `피격 시 반격 · 적 디버프마다 추가 피해`;
    default: return effect.label||effect.type;
  }
}
function renderPrepSkillPreview(){
  const host=$('navigatorSkillPreview');if(!host)return;host.innerHTML='';
  const selected=getSelectedNavigators();
  selected.forEach((nav,slotIndex)=>{
    const card=document.createElement('section');card.className='prep-nav-skill-card';
    const head=document.createElement('div');head.className='prep-nav-skill-head';
    const heading=document.createElement('strong');heading.textContent=`${slotIndex+1}. ${nav.name}`;
    const passive=document.createElement('span');passive.textContent=`패시브 · ${nav.passive.name}`;
    head.append(heading,passive);card.appendChild(head);
    nav.skills.forEach((skill,index)=>{
      const item=document.createElement('div');item.className='prep-skill-item';
      const title=document.createElement('div');title.className='prep-skill-item-title';
      const key=document.createElement('kbd');
      const keys=state.ship.id==='gods-servant'?[['I','O','P'],['J','K','L'],['B','N','M']][slotIndex]:['J','K','L'];
      key.textContent=keys[index];
      const name=document.createElement('strong');name.textContent=skill.name;
      const cooldown=document.createElement('small');cooldown.className='prep-skill-cooldown';cooldown.textContent=`재사용 ${skill.cooldown||12}초`;
      title.append(key,name,cooldown);item.appendChild(title);
      const details=document.createElement('ul');details.className='prep-effect-list';
      skill.effects.forEach(effect=>{const li=document.createElement('li');li.textContent=effectText(effect);details.appendChild(li);});
      item.appendChild(details);card.appendChild(item);
    });
    const passiveEffects=document.createElement('div');passiveEffects.className='prep-passive-effects';
    const passiveText=document.createElement('strong');passiveText.textContent=`패시브 효과: ${nav.passive.desc}`;
    passiveEffects.appendChild(passiveText);
    (nav.passive.effects||[]).forEach(effect=>{const line=document.createElement('small');line.textContent=effectText(effect);passiveEffects.appendChild(line);});
    card.appendChild(passiveEffects);host.appendChild(card);
  });
}

function renderNavigatorSlots(){
  const slots=state.ship.slots||1;const host=$('navigatorSlots');host.innerHTML='';
  for(let i=0;i<slots;i++){
    const n=NAVIGATORS[state.navigators[i]];
    const div=document.createElement('div');div.className='navigator-slot';
    const label=document.createElement('div');label.className='slot-label';label.innerHTML=`항해사 ${i+1}<small>${state.ship.id==='gods-servant'?['I / O / P','J / K / L','B / N / M'][i]:'J / K / L'}</small>`;
    const body=document.createElement('div');
    const select=document.createElement('select');select.className='select-input';select.dataset.slot=String(i);
    NAVIGATORS.forEach((nav,index)=>{const opt=document.createElement('option');opt.value=index;opt.textContent=`${nav.name} · ${nav.origin}`;select.appendChild(opt);});select.value=state.navigators[i];
    const info=document.createElement('div');info.className='slot-info';info.innerHTML=`<strong>${n.passive.name}</strong> · ${n.passive.desc}`;
    select.addEventListener('change',()=>{state.navigators[i]=Number(select.value);renderNavigatorSlots();renderRoster();updateHud();renderSkills();});
    body.append(select,info);div.append(label,body);host.appendChild(div);
  }
  renderPrepSkillPreview();
}
function renderRoster(){
  const host=$('navigatorRoster');host.innerHTML='';
  NAVIGATORS.forEach((n,i)=>{const b=document.createElement('button');b.className='roster-item'+(state.navigators.slice(0,state.ship.slots||1).includes(i)?' active':'');b.innerHTML=`<strong>${String(i+1).padStart(2,'0')}. ${n.name}</strong><small>${n.origin}</small>`;b.addEventListener('click',()=>{const slot=Number(document.querySelector('.navigator-slot select')?.dataset.slot||0);state.navigators[slot]=i;renderNavigatorSlots();renderRoster();updateHud();renderSkills();});host.appendChild(b);});
}
function renderSkills(){
  const selected=getSelectedNavigators();const host=$('skillButtons');host.innerHTML='';
  const special=state.ship.id==='gods-servant';
  const keyGroups=special?[[ 'I','O','P'],['J','K','L'],['B','N','M']]:[['J','K','L']];
  selected.forEach((nav,idx)=>nav.skills.forEach((skill,j)=>{
    const key=keyGroups[idx][j];const b=document.createElement('button');b.className='skill-button';b.dataset.key=key;b.title=`${nav.name}: ${skill.name} · ${(skill.effects||[]).map(effectText).join(' / ')}`;
    b.innerHTML=`<span class="skill-key">${key}</span><span class="skill-name">${skill.name}</span><span class="skill-desc">${skill.desc}</span>`;
    b.addEventListener('click',()=>useSkill(idx,j,key));host.appendChild(b);
  }));
  $('skillCaptainLabel').textContent=selected.map(n=>n.name).join(' · ');
  $('navigatorNames').textContent=selected.map(n=>n.name).join(' / ');
}
function updateHud(){
  const maxHull=getMaxHull(),maxAmmo=getMaxAmmo();
  $('hullText').textContent=`${fmt(state.hull)} / ${fmt(maxHull)}`;$('hullMeter').style.width=`${clamp(state.hull/maxHull*100,0,100)}%`;
  $('ammoText').textContent=`${fmt(state.ammo)} / ${fmt(maxAmmo)}`;$('ammoMeter').style.width=`${clamp(state.ammo/maxAmmo*100,0,100)}%`;
  $('crewText').textContent=`${fmt(state.crew)} / ${fmt(getMaxCrew())}`;$('crewMeter').style.width=`${clamp(state.crew/getMaxCrew()*100,0,100)}%`;
  $('armorValue').textContent=fmt(state.ship.armor+passiveTotals().armor);$('shipDamageValue').textContent=fmt(state.ship.shipDamage*(1+passiveTotals().damage));$('crewDamageValue').textContent=fmt(state.ship.crewDamage*(1+passiveTotals().crewDamage));
  $('cargoValue').textContent=`${fmt(state.cargo)} t`;$('shipSpeed').textContent=`속도 ${Math.abs(state.speed).toFixed(1)}${state.speed<-.05?' 후진':''}`;
  const throttleNames=['전속 후진','반속 후진','정지','1/4 전진','1/2 전진','3/4 전진','전속'];
  $('throttleName').textContent=throttleNames[state.throttle+2]||'정지';
  $('throttleSteps').querySelectorAll('[data-notch]').forEach(el=>el.classList.toggle('active',Number(el.dataset.notch)===state.throttle));
  $('rudderName').textContent=Math.abs(state.rudder)<.08?'중앙':state.rudder<0?'좌현':'우현';
  $('headingValue').textContent=`${((state.heading*180/Math.PI%360)+360)%360|0}°`;
  $('enemyHullText').textContent=state.enemyAlive?`${fmt(state.enemyHull)} / ${fmt(state.enemyMaxHull)}`:'격침';$('enemyHullMeter').style.width=`${state.enemyAlive?clamp(state.enemyHull/state.enemyMaxHull*100,0,100):0}%`;
  $('enemyStatus').textContent=state.enemyAlive?'교전 중':'격침';$('enemyName').textContent=state.enemyAlive?'해적 프리깃':'침몰한 해적선';
  const dist=player.position.distanceTo(enemy.position);$('enemyRange').textContent=`거리 ${fmt(dist)} m`;
  const debuffNames={weakened:'화력 약화',exposed:'방어 노출',slowed:'기동 저하',burning:'화상'};
  $('enemyDebuffText').textContent=state.enemyDebuffs.length?state.enemyDebuffs.map(d=>`${debuffNames[d.status]||d.status} ${Math.ceil(d.remaining)}초`).join(' · '):'적 디버프 없음';
  updateCannonReadout();
}
function setShip(shipId){
  if (!isShipUnlocked(shipId)) {
    toast('아직 해금하지 않은 함선이다.');
    return;
  }
  const next=SHIPS.find(s=>s.id===shipId);
  if (!next) return;
  state.ship=next;
  updateShipSelect();renderRoster();updateShipModel();
  state.hull=clamp(state.hull,1,getMaxHull());state.ammo=clamp(state.ammo,0,getMaxAmmo());state.crew=clamp(state.crew,0,getMaxCrew());
  saveProgress();
  updateHud();renderSkills();renderUnlockPanel();
}

function setPrepVisible(visible) {
  const overlay = $('prepOverlay');
  // hidden 속성과 클래스, 인라인 표시를 함께 동기화해 브라우저별 표시 상태 꼬임을 방지한다.
  overlay.hidden = !visible;
  overlay.classList.toggle('hidden', !visible);
  overlay.style.display = visible ? '' : 'none';
}
function launchVoyage() {
  if (state.started) return;
  if (!isShipUnlocked(state.ship.id)) {
    toast('해금한 함선만 출항할 수 있다.');
    return;
  }
  // 준비 화면을 먼저 닫는다. 이후 초기화 과정에서 오류가 발생해도 화면이 남지 않는다.
  setPrepVisible(false);
  state.started=true;
  state.hull=getMaxHull();
  state.ammo=getMaxAmmo();
  state.crew=getMaxCrew();
  state.speed=0;
  state.throttle=0;
  state.rudder=0;
  state.cameraYaw=0;state.cameraPitch=0;state.cameraZoom=1;state.freeLook=false;
  state.enemyAlive=true;
  state.enemyHull=state.enemyMaxHull;
  state.enemyRespawn=0;
  state.enemyFire=3;
  state.enemyAmmo=enemyData.ammo;
  state.enemyDebuffs=[];
  state.fortPhase='approach';
  state.fortTradeTons=0;
  state.fortTradeReward=0;
  fortFlag.material.color.setHex(0x7d3430);
  state.playerBuffs={speedUntil:0,damageUntil:0,armorUntil:0,dodgeUntil:0,damageReduction:1,damageReductionUntil:0,enemyWeakUntil:0,enemyWeak:1,turnUntil:0,turnMult:1,reloadUntil:0,reloadMult:1};
  state.skillCooldowns={};
  for (const ball of cannonballs) scene.remove(ball.mesh);
  cannonballs.length=0;
  // 적 함선 객체는 state.enemy가 아니라 enemy 변수에 보관되어 있다.
  enemy.position.set(0,0,92);
  enemy.rotation.y=Math.PI;
  scene.add(enemy);
  $('objectiveText').textContent='교역요새로 항해하라 · 화물 납품으로 교역권을 확보하라';
  toast(`${state.ship.name} 출항! 해금된 함선은 다음 항해에도 계속 보유한다.`);
  updateHud();
  renderSkills();
}

// 출항 전 함선 / 항해사 UI
renderShipOptions();
$('shipSelect').value=state.ship.id;
$('shipSelect').addEventListener('change',e=>setShip(e.target.value));
$('unlockNextButton').addEventListener('click',e=>{
  const shipId=e.currentTarget.dataset.shipId;
  if(shipId) unlockShip(shipId);
});
$('cargoRange').addEventListener('input',e=>{
  state.cargo=Number(e.target.value);
  $('cargoAmountLabel').textContent=`${fmt(state.cargo)} / ${fmt(state.ship.cargo)} t`;
  $('cargoSpeedNote').textContent=`현재 적재 상태 예상 속도: ${getBaseSpeed().toFixed(1)} · 비적재 시 최대 +10%`;
});
$('startButton').addEventListener('click',launchVoyage);
$('prepButton').addEventListener('click',()=>{
  state.started=false;
  setPrepVisible(true);
  renderShipOptions();
  renderUnlockPanel();
});
renderNavigatorSlots();renderRoster();updateShipSelect();renderUnlockPanel();renderSkills();updateHud();

function applyEnemyDebuff(status,duration,power=1,tickDamageRatio=0,tickInterval=1){
  const existing=state.enemyDebuffs.find(d=>d.status===status);
  if(existing){existing.remaining=Math.max(existing.remaining,duration);existing.power=power;existing.tickDamageRatio=Math.max(existing.tickDamageRatio||0,tickDamageRatio);existing.tickInterval=tickInterval;existing.tickClock=tickInterval;return;}
  state.enemyDebuffs.push({status,remaining:duration,power,tickDamageRatio,tickInterval,tickClock:tickInterval});
}
function enemyDebuffCount(){return new Set(state.enemyDebuffs.filter(d=>d.remaining>0).map(d=>d.status)).size;}
function applySkillEffect(effect,nav,skill){
  const p=passiveTotals();
  switch(effect.type){
    case 'cannonVolley': {
      const result=fireShipVolley(player,state.ship,enemy.position,'player',(effect.multiplier||1)*(1+(p.damage||0))*(state.clock<state.playerBuffs.damageUntil?(state.playerBuffs.damageMult||1):1),state.ammo);
      state.ammo=Math.max(0,state.ammo-result.fired);
      if(result.fired){const reloadMult=state.clock<(state.playerBuffs.reloadUntil||0)?(state.playerBuffs.reloadMult||1):1;state.reload=Math.max(state.reload,.85*reloadMult);}
      return result.fired?`발사 가능 포문 ${result.fired}문 사격`:'적 함선이 모든 포문의 화각 밖에 있음';
    }
    case 'directDamage': {
      if(!state.enemyAlive)return '공격할 적 함선이 없음';
      const mult=(effect.multiplier||1)*(1+(p.damage||0))*(state.clock<state.playerBuffs.damageUntil?(state.playerBuffs.damageMult||1):1);
      hitEnemy(state.ship.shipDamage*mult);return '대함 피해';
    }
    case 'damageByShipPower': {
      if(!state.enemyAlive)return '공격할 적 함선이 없음';
      hitEnemy(state.ship.shipDamage*(effect.ratio||0)*(1+(p.damage||0)));return '대함 화력 비례 추가 피해';
    }
    case 'damageByCurrentHull': {
      if(!state.enemyAlive)return '공격할 적 함선이 없음';
      hitEnemy(Math.max(0,state.hull)*(effect.ratio||0));return '현재 내구도 비례 추가 피해';
    }
    case 'damageByDebuffs': {
      if(!state.enemyAlive)return '공격할 적 함선이 없음';
      const stacks=Math.min(enemyDebuffCount(),effect.cap||5);
      const amount=state.ship.shipDamage*(effect.ratio||0)*stacks*(1+(p.damage||0));
      if(amount>0)hitEnemy(amount);
      return `디버프 ${stacks}개 비례 추가 피해`;
    }
    case 'healMaxHullPct': {
      const amount=getMaxHull()*(effect.percent||0)*(1+(p.repair||0));
      state.hull=clamp(state.hull+amount,0,getMaxHull());return `내구도 ${fmt(amount)} 회복`;
    }
    case 'restoreAmmo': {
      state.ammo=clamp(state.ammo+(effect.amount||0),0,getMaxAmmo());return `화약 ${effect.amount}개 보충`;
    }
    case 'restoreCrew': {
      state.crew=clamp(state.crew+(effect.amount||0),0,getMaxCrew());return `선원 ${effect.amount}명 회복`;
    }
    case 'buff': {
      const until=state.clock+(effect.duration||8);
      if(effect.stat==='speed'){state.playerBuffs.speedUntil=until;state.playerBuffs.speedMult=effect.multiplier||1;}
      if(effect.stat==='damage'){state.playerBuffs.damageUntil=until;state.playerBuffs.damageMult=effect.multiplier||1;}
      if(effect.stat==='armor'){state.playerBuffs.armorUntil=until;state.playerBuffs.armorBonus=effect.amount||0;}
      if(effect.stat==='turn'){state.playerBuffs.turnUntil=until;state.playerBuffs.turnMult=effect.multiplier||1;}
      if(effect.stat==='reload'){state.playerBuffs.reloadUntil=until;state.playerBuffs.reloadMult=effect.multiplier||1;}
      return `${effect.stat} 강화`;
    }
    case 'damageReduction': {
      state.playerBuffs.damageReduction=1-(effect.reduction||0);
      state.playerBuffs.damageReductionUntil=state.clock+(effect.duration||6);
      return `받는 피해 ${Math.round((effect.reduction||0)*100)}% 감소`;
    }
    case 'dodge': state.playerBuffs.dodgeUntil=state.clock+(effect.duration||3);return '회피 기동';
    case 'applyDebuff':
      if(state.enemyAlive){applyEnemyDebuff(effect.status,effect.duration||8,effect.power||1,0);return `${effectText(effect)} 적용`;}
      return '공격할 적 함선이 없음';
    case 'damageOverTime':
      if(state.enemyAlive){applyEnemyDebuff(effect.status||'burning',effect.duration||5,1,effect.ratio||.1,effect.interval||1);return '지속 피해 부여';}
      return '공격할 적 함선이 없음';
    default:return '효과 없음';
  }
}
function useSkill(navIndex,skillIndex,key){
  if(!state.started){toast('먼저 출항해야 한다.');return;}
  const nav=getSelectedNavigators()[navIndex];if(!nav)return;const skill=nav.skills[skillIndex];if(!skill)return;
  const now=state.clock;if(!state.skillCooldowns)state.skillCooldowns={};
  const cdKey=`${nav.id}-${skillIndex}`;
  if((state.skillCooldowns[cdKey]||0)>now){toast(`${skill.name}: 재사용 대기 중`);return;}
  state.skillCooldowns[cdKey]=now+(skill.cooldown||12);
  const messages=[];
  for(const effect of (skill.effects||[]))messages.push(applySkillEffect(effect,nav,skill));
  toast(`${nav.name} · ${skill.name}: ${messages.filter(Boolean).join(' / ')}`);
  updateHud();updateCannonReadout();
}

function firePlayer(){
  if(!state.started)return;
  if(!state.enemyAlive){toast('사격할 적 함선이 없다.');return;}
  if(state.reload>0)return;
  if(state.ammo<=0){toast('화약이 부족하다. 항해사 스킬로 보충하라.');return;}
  const p=passiveTotals();
  const free=Math.random()<(p.freeShot||0);
  const multiplier=(1+(p.damage||0))*(state.clock<state.playerBuffs.damageUntil?(state.playerBuffs.damageMult||1):1);
  const result=fireShipVolley(player,state.ship,enemy.position,'player',multiplier,state.ammo);
  if(!result.fired){updateCannonReadout();toast('적 함선이 포문의 화각 밖에 있다. 선회하여 측면 또는 선수·선미를 조준하라.');return;}
  if(!free)state.ammo=Math.max(0,state.ammo-result.fired);
  const activeReload=state.clock<(state.playerBuffs.reloadUntil||0)?(state.playerBuffs.reloadMult||1):1;
  state.reload=Math.max(.42,(1.15-(p.reload||0))*activeReload);
  toast(`${cannonGroupLabel(result.group)} ${result.fired}문 발사`);
  updateHud();updateCannonReadout();
}
function enemyFire(){
  if(!state.enemyAlive)return;
  const weak=state.enemyDebuffs.filter(d=>d.status==='weakened').reduce((v,d)=>v*d.power,1);
  const result=fireShipVolley(enemy,enemyData,player.position,'enemy',weak,state.enemyAmmo);
  if(!result.fired)return;
  state.enemyAmmo=Math.max(0,state.enemyAmmo-result.fired);
  $('combatLog').textContent=`적 함선이 ${cannonGroupLabel(result.group)} ${result.fired}문을 발사했다. 선회하여 회피하라.`;
}

function hitEnemy(damage){
  if(!state.enemyAlive)return;
  const exposure=state.enemyDebuffs.filter(d=>d.status==='exposed').reduce((value,d)=>value*(d.power||1.25),1);
  const effective=damage*exposure*100/(100+enemyData.armor);state.enemyHull-=effective;
  $('combatLog').textContent=`적 함선에 ${fmt(effective)} 피해를 입혔다.`;
  if(state.enemyHull<=0){
    state.enemyHull=0;state.enemyAlive=false;state.enemyDebuffs=[];scene.remove(enemy);state.gold+=120;saveProgress();renderUnlockPanel();
    $('objectiveText').textContent='첫 해적선을 격침했다 · 교역요새로 항해하라';$('combatLog').textContent='적 함선이 침몰했다. 금화 120을 획득했다.';state.enemyRespawn=8;toast('적 함선 격침! 금화 120 획득');
  }
}
function triggerCounterattackPassives(){
  if(!state.enemyAlive)return;
  const debuffs=enemyDebuffCount();
  for(const nav of getSelectedNavigators()){
    for(const effect of (nav.passive.effects||[])){
      if(effect.type!=='counterattackOnHit')continue;
      const capped=Math.min(debuffs,effect.cap||debuffs);
      const amount=state.ship.shipDamage*((effect.baseRatio||0)+capped*(effect.perDebuffRatio||0));
      if(amount>0){hitEnemy(amount);toast(`${nav.name}의 패시브 반격 · 디버프 ${debuffs}개 · ${fmt(amount)} 추가 피해`);}
    }
  }
}
function hitPlayer(damage){
  if(state.clock<state.playerBuffs.dodgeUntil){toast('회피 성공! 적 포탄이 빗나갔다.');return;}
  const p=passiveTotals();const armor=state.ship.armor+p.armor+(state.clock<state.playerBuffs.armorUntil?(state.playerBuffs.armorBonus||0):0);
  const weakness=state.clock<state.playerBuffs.enemyWeakUntil?state.playerBuffs.enemyWeak:1;
  const reduction=state.clock<state.playerBuffs.damageReductionUntil?state.playerBuffs.damageReduction:1;
  const effective=damage*weakness*100/(100+armor)*reduction;
  state.hull-=effective;$('combatLog').textContent=`우리 함선이 ${fmt(effective)} 피해를 입었다.`;
  if(state.hull>0)triggerCounterattackPassives();
  if(state.hull<=0){state.hull=0;state.speed=0;toast('함선의 내구도가 0이 되었다. 준비 화면에서 다시 출항하라.');$('objectiveText').textContent='함선이 침몰했다';state.started=false;setPrepVisible(true);}
}

const keys={};
window.addEventListener('keydown',(e)=>{
  const key=e.key.toLowerCase();
  if([' ','tab','arrowup','arrowdown','arrowleft','arrowright'].includes(key))e.preventDefault();
  if(key==='m'){
    if(state.ship.id==='gods-servant'&&state.started&&!e.shiftKey){
      if(!keys[key])useSkill(2,2,'M');
      keys[key]=true;
      return;
    }
    toggleMap(true);return;
  }
  if(key==='tab'){if(!$('prepOverlay').classList.contains('hidden'))return;$('miniMapPanel').classList.toggle('hidden');return;}
  if(key==='escape'){$('mapOverlay').classList.add('hidden');return;}
  if(!keys[key]){
    // W/S는 누르고 있는 동안 속도를 바꾸는 방식이 아니라 기관 전령의 단계를 한 칸씩 바꾼다.
    if(state.started&&key==='w'){state.throttle=clamp(state.throttle+1,-2,4);updateHud();}
    if(state.started&&key==='s'){state.throttle=clamp(state.throttle-1,-2,4);updateHud();}
    if(key===' ')firePlayer();
    const special=state.ship.id==='gods-servant';
    if(special){const mapping={i:[0,0],o:[0,1],p:[0,2],j:[1,0],k:[1,1],l:[1,2],b:[2,0],n:[2,1],m:[2,2]};if(mapping[key])useSkill(mapping[key][0],mapping[key][1],key.toUpperCase());}
    else{const mapping={j:[0,0],k:[0,1],l:[0,2]};if(mapping[key])useSkill(mapping[key][0],mapping[key][1],key.toUpperCase());}
  }
  keys[key]=true;
});
window.addEventListener('keyup',(e)=>{keys[e.key.toLowerCase()]=false;});
function updateFort(dt=0){
  if(!state.started){$('fortPanel').classList.add('hidden');return;}
  const distance=player.position.distanceTo(fortGroup.position);
  const visible=distance<190||state.fortPhase==='captured';
  $('fortPanel').classList.toggle('hidden',!visible);
  $('fortDistance').textContent=`거리 ${fmt(distance)} m`;
  $('fortTradeText').textContent=`${fmt(state.fortTradeTons)} / ${fmt(state.fortTradeGoal)} t`;
  $('fortTradeMeter').style.width=`${clamp(state.fortTradeTons/state.fortTradeGoal*100,0,100)}%`;
  const button=$('fortTradeButton');
  if(state.fortPhase==='approach'&&distance<62){
    state.fortPhase='trading';
    $('objectiveText').textContent='교역요새 도착 · 화물 납품으로 교역권을 확보하라';
    $('fortStatus').textContent='교역 협상 가능';
    toast('교역요새에 도착했다. 화물을 납품해 교역권을 확보하라.');
  }
  if(state.fortPhase==='approach'){
    $('fortStatus').textContent='접근 중';
    $('fortNote').textContent='표시된 교역요새까지 항해하라. 300t의 화물을 납품하면 교역권을 확보할 수 있다.';
    button.disabled=true;button.textContent=distance<62?'교역 협상':'요새에 접근하라';
  }else if(state.fortPhase==='trading'){
    const inRange=distance<=62;
    const remaining=state.fortTradeGoal-state.fortTradeTons;
    const canDeliver=inRange&&state.cargo>0&&remaining>0;
    $('fortStatus').textContent=inRange?'교역 협상 중':'부두로 접근';
    $('fortNote').textContent=inRange?`화물 ${fmt(state.cargo)}t 보유 · 납품 누적 ${fmt(state.fortTradeTons)}t · 100t 단위로 납품한다.`:'부두 가까이 접근해야 화물을 납품할 수 있다.';
    button.disabled=!canDeliver;
    button.textContent=!inRange?'부두로 접근':state.cargo<=0?'납품할 화물 없음':`화물 ${fmt(Math.min(100,state.cargo,remaining))}t 납품`;
  }else if(state.fortPhase==='captured'){
    $('fortStatus').textContent='교역권 확보';
    $('fortNote').textContent=`교역 계약 완료 · 총 ${fmt(state.fortTradeTons)}t 납품 · 보상 ${fmt(state.fortTradeReward)} 금화 획득`;
    button.disabled=true;button.textContent='교역요새 확보 완료';
  }
}
function deliverFortCargo(){
  if(!state.started||state.fortPhase!=='trading')return;
  const distance=player.position.distanceTo(fortGroup.position);
  if(distance>62){toast('부두 가까이 접근해야 한다.');return;}
  const remaining=state.fortTradeGoal-state.fortTradeTons;
  const delivered=Math.min(100,state.cargo,remaining);
  if(delivered<=0){toast('납품할 화물이 부족하다.');return;}
  state.cargo-=delivered;
  state.fortTradeTons+=delivered;
  const shipmentPay=Math.round(delivered*2);
  state.gold+=shipmentPay;
  toast(`${fmt(delivered)}t 납품 완료 · ${fmt(shipmentPay)} 금화 획득`);
  if(state.fortTradeTons>=state.fortTradeGoal){
    const remainingCargoPay=Math.round(state.cargo*2.5);
    state.gold+=remainingCargoPay;
    state.fortTradeReward=state.fortTradeTons*2+remainingCargoPay;
    state.cargo=0;
    state.fortPhase='captured';
    fortFlag.material.color.setHex(0x5e9d83);
    $('objectiveText').textContent='교역요새 교역권 확보 완료 · 출항 준비 화면에서 다음 항해를 준비하라';
    toast(`교역권 확보! 총 ${fmt(state.fortTradeReward)} 금화 정산 완료`);
  }
  saveProgress();updateHud();updateFort();
}
$('fortTradeButton').addEventListener('click',deliverFortCargo);
function toggleMap(show){$('mapOverlay').classList.toggle('hidden',!show);if(show)drawMap($('largeMap'));}
$('mapButton').addEventListener('click',()=>toggleMap(true));$('closeMap').addEventListener('click',()=>toggleMap(false));

// 우클릭 드래그는 함선을 움직이지 않고 시점만 자유롭게 둘러본다.
renderer.domElement.addEventListener('contextmenu',e=>e.preventDefault());
renderer.domElement.addEventListener('pointerdown',e=>{
  if(e.button!==2||!state.started)return;
  state.freeLook=true;renderer.domElement.setPointerCapture?.(e.pointerId);
});
window.addEventListener('pointermove',e=>{
  if(!state.freeLook)return;
  state.cameraYaw=clamp(state.cameraYaw-e.movementX*.0032,-1.45,1.45);
  state.cameraPitch=clamp(state.cameraPitch+e.movementY*.0018,-.28,.34);
});
window.addEventListener('pointerup',e=>{if(e.button===2)state.freeLook=false;});
window.addEventListener('pointercancel',()=>{state.freeLook=false;});
window.addEventListener('wheel',e=>{
  if(!$('prepOverlay').classList.contains('hidden'))return;
  state.cameraZoom=clamp(state.cameraZoom*Math.exp(e.deltaY*.00085),.68,1.65);
},{passive:true});

function updateShip(dt){
  const controls=state.started;
  if(controls){
    const maxSpeed=getBaseSpeed()*(state.clock<state.playerBuffs.speedUntil?(state.playerBuffs.speedMult||1):1);
    // v0.6.0: 조타 응답과 회전력을 상향했다. 대형함의 관성은 남기되 저속에서도 조타가 완전히 죽지 않게 한다.
    const handlingFactor=clamp(Math.pow(17/Math.max(8,state.ship.length),.20),.82,1.12);
    const desiredRudder=(keys['d']?1:0)-(keys['a']?1:0); // A 좌현, D 우현
    state.rudder+=(desiredRudder-state.rudder)*clamp(dt*(2.45*handlingFactor+.35),0,1);
    const turnDrag=1-Math.abs(state.rudder)*.085;
    const targetSpeed=state.throttle>=0 ? maxSpeed*(state.throttle/4)*turnDrag : -maxSpeed*(Math.abs(state.throttle)/2)*.22*turnDrag;
    const speedDelta=targetSpeed-state.speed;
    const accel=maxSpeed*(speedDelta>=0?.155:.22)*handlingFactor;
    state.speed+=clamp(speedDelta,-accel*dt,accel*dt);
    const speedRatio=clamp(Math.abs(state.speed)/Math.max(1,maxSpeed),0,1);
    const activeTurnBoost=state.clock<(state.playerBuffs.turnUntil||0)?(state.playerBuffs.turnMult||1):1;
    const turnRate=.19*handlingFactor*(.28+.72*speedRatio)*activeTurnBoost;
    state.heading+=state.rudder*turnRate*(state.speed<-.05?-1:1)*dt;
  }else{
    state.speed*=Math.pow(.86,dt);
    state.rudder*=Math.pow(.25,dt);
  }
  const direction=new THREE.Vector3(Math.sin(state.heading),0,Math.cos(state.heading));
  player.position.addScaledVector(direction,state.speed*dt*.55);
  const speedRatio=clamp(Math.abs(state.speed)/Math.max(1,getBaseSpeed()),0,1);
  const waveY=oceanHeightAt(player.position.x,player.position.z,state.clock);
  player.position.y=-.56+waveY;
  const slopeX=(oceanHeightAt(player.position.x+2,player.position.z,state.clock)-oceanHeightAt(player.position.x-2,player.position.z,state.clock))*.25;
  const slopeZ=(oceanHeightAt(player.position.x,player.position.z+2,state.clock)-oceanHeightAt(player.position.x,player.position.z-2,state.clock))*.25;
  // 실제 파도 기울기에 맞춰 선체가 천천히 들리고 기운다.
  player.rotation.y=state.heading;
  player.rotation.z=-slopeX*.065+Math.sin(state.clock*.72)*.008-state.rudder*speedRatio*.028;
  player.rotation.x=slopeZ*.055+Math.sin(state.clock*.9+1.2)*.006;
  if(player.userData.wake){
    const wakeOpacity=.055+.34*speedRatio;
    player.userData.wake.foam.material.opacity=wakeOpacity;
    player.userData.wake.left.material.opacity=wakeOpacity*1.25;
    player.userData.wake.right.material.opacity=wakeOpacity*1.25;
  }
  // 선미를 따라가는 3인칭 카메라. Shift를 누르면 먼 거리의 상황을 좁은 화각으로 본다.
  const zoom=state.cameraZoom;
  const cameraBack=Math.max(27,state.ship.length*1.22)*zoom;
  const cameraHeight=Math.max(15,state.ship.mast*.88+5)*zoom;
  const cameraYaw=state.heading+state.cameraYaw;
  const desiredCamera=new THREE.Vector3(0,cameraHeight,-cameraBack)
    .applyAxisAngle(new THREE.Vector3(1,0,0),state.cameraPitch)
    .applyAxisAngle(new THREE.Vector3(0,1,0),cameraYaw).add(player.position);
  camera.position.lerp(desiredCamera,1-Math.pow(.0008,dt));
  const look=player.position.clone().add(new THREE.Vector3(Math.sin(cameraYaw),0,Math.cos(cameraYaw)).multiplyScalar(Math.max(22,state.ship.length*.8)));
  look.y+=Math.max(2,state.ship.mast*.28);
  if(keys['shift']&&state.enemyAlive)look.lerp(enemy.position.clone().add(new THREE.Vector3(0,4,0)),.62);
  camera.lookAt(look);
  const targetFov=keys['shift']?27:55;
  camera.fov+= (targetFov-camera.fov)*clamp(dt*3.8,0,1);
  camera.updateProjectionMatrix();
}
function updateEnemy(dt){
  if(!state.started)return;
  if(!state.enemyAlive){state.enemyRespawn-=dt;if(state.enemyRespawn<=0){state.enemyAlive=true;state.enemyHull=state.enemyMaxHull;state.enemyAmmo=enemyData.ammo;state.enemyDebuffs=[];enemy.position.copy(player.position).add(new THREE.Vector3(0,0,95));enemy.rotation.y=Math.PI;scene.add(enemy);$('combatLog').textContent='새로운 해적선이 수평선에 나타났다.';}return;}
  for(const debuff of state.enemyDebuffs){
    debuff.remaining-=dt;
    if(debuff.tickDamageRatio>0){debuff.tickClock-=dt;if(debuff.tickClock<=0&&state.enemyAlive){debuff.tickClock+=debuff.tickInterval;hitEnemy(state.ship.shipDamage*debuff.tickDamageRatio);}}
  }
  state.enemyDebuffs=state.enemyDebuffs.filter(d=>d.remaining>0);
  if(!state.enemyAlive)return;
  const toward=player.position.clone().sub(enemy.position);toward.y=0;const dist=toward.length();
  const slow=state.enemyDebuffs.filter(d=>d.status==='slowed').reduce((v,d)=>v*d.power,1);
  if(dist>42){toward.normalize();enemy.position.addScaledVector(toward,enemyData.speed*slow*dt*.28);enemy.rotation.y=Math.atan2(toward.x,toward.z);}
  else{enemy.rotation.y+=Math.sin(state.clock*.45)*.002;}
  enemy.position.y=-.56+oceanHeightAt(enemy.position.x,enemy.position.z,state.clock);
  const enemySlopeX=(oceanHeightAt(enemy.position.x+2,enemy.position.z,state.clock)-oceanHeightAt(enemy.position.x-2,enemy.position.z,state.clock))*.25;
  const enemySlopeZ=(oceanHeightAt(enemy.position.x,enemy.position.z+2,state.clock)-oceanHeightAt(enemy.position.x,enemy.position.z-2,state.clock))*.25;
  enemy.rotation.z=-enemySlopeX*.06+Math.sin(state.clock*.61+1)*.006;enemy.rotation.x=enemySlopeZ*.052;
  state.enemyFire-=dt;if(state.enemyFire<=0&&dist<150&&state.enemyAmmo>0){enemyFire();state.enemyFire=4.5+Math.random()*1.6;}
}
function updateBalls(dt){
  for(let i=cannonballs.length-1;i>=0;i--){const b=cannonballs[i];b.mesh.position.addScaledVector(b.dir,b.speed*dt);b.life-=dt;let remove=b.life<=0;
    if(!remove&&b.owner==='player'&&state.enemyAlive&&b.mesh.position.distanceTo(enemy.position.clone().add(new THREE.Vector3(0,1,0)))<3.7){hitEnemy(b.damage);remove=true;}
    else if(!remove&&b.owner==='enemy'&&b.mesh.position.distanceTo(player.position.clone().add(new THREE.Vector3(0,1.5,0)))<3.7){hitPlayer(b.damage);remove=true;}
    if(remove){scene.remove(b.mesh);cannonballs.splice(i,1);}
  }
}
function oceanHeightAt(x,z,t){
  return Math.sin((x*.78+z*.62)*.030+t*.78)*1.05
    +Math.sin((-x*.48+z*.88)*.052-t*1.12)*.58
    +Math.sin(x*.115+z*.083+t*1.72)*.19
    +Math.sin((x*.19-z*.98)*.014+t*.39)*1.55
    +Math.sin((x*.91+z*.41)*.092-t*1.94)*.105;
}
function updateSea(){oceanUniforms.uTime.value=state.clock;}
function drawMap(canvas){
  if(!canvas)return;const ctx=canvas.getContext('2d');const w=canvas.width,h=canvas.height;ctx.clearRect(0,0,w,h);
  ctx.fillStyle='#123d4c';ctx.fillRect(0,0,w,h);
  for(let i=0;i<22;i++){const x=(i*73+31)%w,y=(i*47+19)%h;ctx.strokeStyle='rgba(160,207,205,.12)';ctx.beginPath();ctx.arc(x,y,9+(i%5)*3,0,Math.PI*2);ctx.stroke();}
  ctx.strokeStyle='rgba(201,215,184,.24)';ctx.lineWidth=2;ctx.setLineDash([5,6]);ctx.beginPath();ctx.moveTo(w*.5,h*.65);ctx.lineTo(w*.62,h*.28);ctx.stroke();ctx.setLineDash([]);
  const px=w*.5+(player.position.x/500)*w*.42,py=h*.55+(player.position.z/500)*h*.42;
  const ex=w*.5+(enemy.position.x/500)*w*.42,ey=h*.55+(enemy.position.z/500)*h*.42;
  const fx=w*.5+(fortPosition.x/500)*w*.42,fy=h*.55+(fortPosition.z/500)*h*.42;
  ctx.fillStyle=state.fortPhase==='captured'?'#e1c27e':'#75bca6';ctx.beginPath();ctx.arc(fx,fy,canvas=== $('largeMap')?8:5,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#e16c65';if(state.enemyAlive){ctx.beginPath();ctx.arc(ex,ey,canvas===$('largeMap')?7:4,0,Math.PI*2);ctx.fill();}
  ctx.save();ctx.translate(px,py);ctx.rotate(-state.heading);ctx.fillStyle='#f1d58d';ctx.beginPath();ctx.moveTo(0,-(canvas===$('largeMap')?12:7));ctx.lineTo(canvas===$('largeMap')?8:5,canvas===$('largeMap')?9:6);ctx.lineTo(0,canvas===$('largeMap')?5:3);ctx.lineTo(canvas===$('largeMap')?-8:-5,canvas===$('largeMap')?9:6);ctx.closePath();ctx.fill();ctx.restore();
  ctx.fillStyle='rgba(239,242,223,.8)';ctx.font=canvas===$('largeMap')?'16px sans-serif':'9px sans-serif';ctx.fillText('교역요새',fx+10,fy-8);ctx.fillText('플레이어',px+10,py+12);
  if(state.enemyAlive)ctx.fillText('해적선',ex+8,ey+12);
}
function animate(){
  requestAnimationFrame(animate);
  const dt=Math.min(clock.getDelta(),.04);
  state.clock+=dt;
  if(state.reload>0)state.reload=Math.max(0,state.reload-dt);
  updateSea();
  previewOceanUniforms.uTime.value=state.clock;
  updateShip(dt);
  updateEnemy(dt);
  updateBalls(dt);
  updateFort(dt);
  updateHud();
  drawMap($('miniMap'));
  if(!$('mapOverlay').classList.contains('hidden'))drawMap($('largeMap'));
  renderer.render(scene,camera);
  if(previewShip&&!previewDragging){previewShip.rotation.y+=dt*.12;}
  previewRenderer.render(previewScene,previewCamera);
}
animate();

window.addEventListener('resize',()=>{camera.aspect=window.innerWidth/window.innerHeight;camera.updateProjectionMatrix();renderer.setSize(window.innerWidth,window.innerHeight);renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.65));previewCamera.aspect=Math.max(1,previewHost.clientWidth)/Math.max(1,previewHost.clientHeight);previewCamera.updateProjectionMatrix();previewRenderer.setSize(Math.max(1,previewHost.clientWidth),Math.max(1,previewHost.clientHeight));});
