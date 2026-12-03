window.OFFICE_LEVELS = [
  {
    name: '茶水间', floor: '1F', time: 54, start: [0, 9], exit: [0, -10],
    intro: '拿够三杯咖啡，给最后一班电梯提提神。',
    accent: '#ffcf73', carpet: '#665a93', desk: '#ffddba',
    desks: [[-4.65,-3.7],[4.65,-3.7],[-4.65,2.5],[4.65,2.5]],
    partitions: [],
    targets: [
      {kind:'coffee', at:[-8,5.4]}, {kind:'coffee', at:[7.9,.12]}, {kind:'coffee', at:[0,-5.4]}
    ],
    bosses: [{name:'周主管', speed:1.95, route:[[0,-7.7],[-8.4,-7.7],[-8.4,-.9],[8.35,-.9],[8.35,7.8],[0,7.8],[0,-7.7]]}]
  },
  {
    name: '行政部', floor: '2F', time: 59, start: [0, 9], exit: [8.1, -9.6],
    intro: '先拿工牌，再到两台打印机旁停留，复印下班申请。',
    accent: '#83efbc', carpet: '#4e7185', desk: '#c9e7cc',
    desks: [[-5.25,1.6],[4.65,-3.4],[-4.55,-6.3]],
    partitions: [[2.1,4.4,4.1,.64],[-3,-1.7,.64,4.2]],
    targets: [
      {kind:'badge', at:[-7.8,7.45]}, {kind:'printer', at:[7.7,6.6]}, {kind:'printer', at:[-.55,-8.55]}
    ],
    bosses: [
      {name:'吴经理', speed:2.12, route:[[1.2,-7.2],[1.2,-1.45],[8.8,-1.45],[8.8,-8.1],[1.2,-8.1]]},
      {name:'周主管', speed:1.95, route:[[-8.75,-3.6],[-8.75,5.9],[-3,5.9],[-3,4.1],[-8.75,4.1]]}
    ]
  },
  {
    name: '会议中心', floor: '3F', time: 64, start: [-8.4, 8.8], exit: [0, -10],
    intro: '静音三台会议屏。屏幕断开时会响，关完赶紧走。',
    accent: '#ff9bab', carpet: '#775184', desk: '#ffd1b4',
    desks: [[-4.85,.9],[4.6,-2.7],[-4.95,-6.45],[4.55,4.55]],
    partitions: [[0,1.6,.62,4.15],[-6.15,5.8,5.55,.65],[6.5,-6.2,6.15,.62]],
    targets: [
      {kind:'screen', at:[8.15,7.9]}, {kind:'screen', at:[-9.12,-4.75]}, {kind:'screen', at:[4.3,-8.8]}
    ],
    bosses: [
      {name:'林总', speed:2.38, route:[[0,-8.65],[0,-2.6],[-7.95,-2.6],[-7.95,-9.15],[0,-9.15]]},
      {name:'吴经理', speed:2.14, route:[[8.55,4.7],[8.55,-.45],[1.25,-.45],[1.25,7.2],[8.55,7.2]]}
    ]
  }
];

window.OFFICE_TARGETS = {
  coffee: {icon:'☕', label:'咖啡', duration:0},
  badge: {icon:'▣', label:'工牌', duration:0},
  printer: {icon:'▤', label:'打印机', duration:.55},
  screen: {icon:'▰', label:'会议屏', duration:.7}
};
