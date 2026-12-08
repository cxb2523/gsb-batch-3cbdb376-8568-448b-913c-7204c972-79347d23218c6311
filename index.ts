import { Leafer, Rect } from 'leafer-ui'
import '@leafer-in/viewport' // 视口插件：提供滚轮缩放 / 拖动平移能力

const leafer = new Leafer({
    view: window,
    type: 'viewport', // 视口类型画布，启用缩放平移事件监听

    // 滚轮缩放：以光标位置为锚点缩放画布
    wheel: { zoomMode: true },

    // 缩放范围限制在 0.2 ~ 8 倍，到达边界后钳制不越界
    zoom: { min: 0.2, max: 8 },

    // 按住空白处拖动平移画布（'auto'：空白处平移，图形上拖动图形）
    move: { drag: 'auto' }
})

const rect = new Rect({
    x: 100,
    y: 100,
    width: 100,
    height: 100,
    fill: '#32cd79',
    draggable: true
})

leafer.add(rect)

// 暴露给自动化测试探测
;(window as any).leafer = leafer
;(window as any).rect = rect
