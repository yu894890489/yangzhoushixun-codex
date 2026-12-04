export const screenshots = {
  access: [{ file: 'image1.jpg', caption: '更多与密码输入' }],
  liquid: [
    { file: 'image2.jpeg', caption: '补液与排气检查 · 原图一' },
    { file: 'image3.jpeg', caption: '补液与排气检查 · 原图二' },
  ],
  start: [{ file: 'image4.jpg', caption: '开机确认界面' }],
  stop: [{ file: 'image5.jpg', caption: '关机确认界面' }],
  settings: [{ file: 'image6.jpeg', caption: '运行参数设置界面' }],
}

const verify = (number, title, detail, target, checks, image) =>
  ({ number, title, detail, target, checks, image })

const identify = (number, operation) =>
  verify(number, '核对设备编号', `比对操作任务和设备铭牌，确认 CDU-01 是本次${operation}的目标设备。`, 'plate',
    ['设备铭牌与任务单编号一致'])
const alarm = (number) =>
  verify(number, '检查面板告警', '检查目标 CDU 面板，确认当前无异常告警。', 'panel', ['CDU 面板无异常告警'])
const unlock = (number) =>
  ({ number, title: '进入操作权限', detail: '在设备面板选择「更多」和「密码输入」，完成模拟身份验证。', target: 'panel', action: 'unlock', image: 'access' })
const record = (number, operation) =>
  verify(number, '通知 ECC 并记录', `模拟通过对讲机告知 ECC ${operation}已完成，并填写设备操作记录。`, 'plate',
    ['已模拟通知 ECC', `已登记${operation}记录`])

export const procedures = {
  startup: {
    title: 'CDU 开机',
    label: '开机流程',
    description: '从设备核对到启动确认，练习 CDU 的标准开机流程。',
    steps: [
      identify('8.1', '启动'),
      alarm('8.2'),
      unlock('8.3'),
      { number: '8.4', title: '设置供液模式', detail: '进入设置，根据运行要求选择流量或压差供液模式。', target: 'panel', action: 'mode', image: 'settings' },
      verify('8.5', '检查管道阀门', '检查 CDU 一次侧与二次侧管道阀门开启正常。', 'valves', ['一次侧阀门开启正常', '二次侧阀门开启正常']),
      verify('8.6', '检查补液与排气', '检查自动补液罐液位，并确认自动排气阀已完成手动排气。', 'valves',
        ['补液罐液位正常', '手动排气已完成'], 'liquid'),
      { number: '8.7', title: '点击开机按钮', detail: '选择操作面板右上角的蓝色「开机」按钮。', target: 'panel', action: 'prepareStart', image: 'start' },
      { number: '8.8', title: '确认开机', detail: '在二次确认界面中选择「确认」，模拟启动设备。', target: 'panel', action: 'confirmStart', image: 'start' },
      verify('8.9', '确认水泵运行', '确认 CDU 二次侧水泵运行正常。', 'pump', ['二次侧水泵运行正常']),
      verify('8.10', '检查旁通阀与压差', '检查二次侧旁通电动阀动作，并核对一次侧、二次侧过滤器压差。', 'valves',
        ['二次侧旁通电动阀动作正常', '一、二次侧过滤器压差正常']),
      record('8.11', '开机'),
    ],
  },
  shutdown: {
    title: 'CDU 关机',
    label: '关机流程',
    description: '练习设备核对、二次确认和停泵验证。',
    steps: [
      identify('9.1', '关机'),
      alarm('9.2'),
      unlock('9.3'),
      { number: '9.4', title: '点击关机按钮', detail: '选择操作面板右上角的绿色「关机」按钮。', target: 'panel', action: 'prepareStop', image: 'stop' },
      { number: '9.5', title: '确认关机', detail: '在二次确认界面中选择「确认」，模拟关闭设备。', target: 'panel', action: 'confirmStop', image: 'stop' },
      verify('9.6', '确认停机状态', '确认 CDU 完全关闭，二次侧循环水泵停止运行，设备无告警。', 'pump',
        ['二次侧循环水泵已停止', 'CDU 已关闭且无告警']),
      record('9.7', '关机'),
    ],
  },
  settings: {
    title: 'CDU 参数调整',
    label: '参数调整',
    description: '练习设置压差、流量与供液温度，并核对运行状态。',
    steps: [
      identify('10.1', '参数调整'),
      alarm('10.2'),
      unlock('10.3'),
      { number: '10.4', title: '修改运行参数', detail: '进入设置，填写本次练习的压差、流量和供液温度目标值。', target: 'panel', action: 'parameters', image: 'settings' },
      verify('10.5', '核对运行数据', '确认 CDU 运行至目标值、二次侧循环水泵运行正常且无告警。', 'pump',
        ['运行数据与设定目标一致', '二次侧循环水泵运行正常', '面板无异常告警']),
      record('10.6', '参数调整'),
    ],
  },
}
