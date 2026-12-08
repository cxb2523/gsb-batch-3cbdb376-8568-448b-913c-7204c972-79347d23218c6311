// Her, on any page of the site: the goo cat the homepage plays with, mounted on the page's own
// <svg class="cat"> (the art build.py puts between <!--cat--> markers).
//   room     the homepage's studio around her: the lamp's pool, the sweep with its bend at her
//            base, and the waking globe while the core comes in.
//   surface  the whole page is her play surface: nothing zooms it, and a phone's tilt and shakes
//            reach her.
// What comes back is how a page makes her feel something: feel(name, ms, after), celebrate(),
// party(), float(name, seconds), blink(kind), smitten(element).
// `rests` is how long her confetti lies splatted on the floor before it drains (s).
import {
    ActRow,
    FaceBlush,
    FacePoint,
    FaceStroke,
    FaceView,
    Mark,
    MarkAsk,
    MarkBubble,
    MarkLaid,
    MarkNow,
    MarkTints,
    Rect,
    Rgb,
    Snapped,
    TailSpring,
    Xy,
} from './goo/layouts.js'

export function mount(cat, { room = false, surface = false, rests = 0 } = {}) {
    // The cursor is a lamp hanging over the page. It lights the keychain for real: every filter's
    // point light sits where the lamp is, and her shadow is cast from it.
    // She has the app's own face and what comes off it: a slice of goo-core, as wasm, says which
    // look each mood is, eases between them, draws her eyes and blush, and lays out her hearts,
    // motes, z's, sweat and sparkles. The page decides what she feels and when.
    // Timings follow research/pixar-feel.md: eyes dart and hold, lids shut all the way, nothing
    // boings.
    const lamps = [...cat.querySelectorAll('.lamp')]
    // The flat goop has no metal to light and casts no shadow; the lamp still lights the page.
    const FLAT = !lamps.length
    const socks = [...cat.querySelectorAll('.sock')]
    const golds = [...cat.querySelectorAll('.gold')]
    const lids = [...cat.querySelectorAll('.lid')]
    const eyes = [...cat.querySelectorAll('.eye')]
    const VIEW = cat.viewBox.baseVal
    const SVG = 'http://www.w3.org/2000/svg'
    const tune = {
        height: 1.6, // × her width
        lift: 0.043, // × her width
        angle: { min: 12, max: 62 }, // degrees off straight down, soft-clamped
        rest: { x: -0.05, y: -0.28 }, // × width, × height from her top-left
        follow: { stiffness: 0.014, damping: 0.235 },
        settle: { stiffness: 0.0045, damping: 0.135 },
        pursuit: { stiffness: 0.02, damping: 0.28 },
        dart: { tau: 24, threshold: 0.14, hold: 300 },
        held: { stiffness: 260, damping: 0.95 },
        home: { stiffness: 30, damping: 1.1 },
        stretch: 26,
    }
    const hover = matchMedia('(hover: hover) and (pointer: fine)')
    const still = matchMedia('(prefers-reduced-motion: reduce)')
    const rand = (a, b) => a + Math.random() * (b - a)
    // Her box on screen, measured once a frame before anything is drawn (reading it after a write
    // would make the browser lay the page out again mid-frame), and reused by every handler.
    let measured = null
    const box = () => measured || (measured = cat.getBoundingClientRect())
    addEventListener('resize', () => {
        measured = null
    })
    addEventListener(
        'scroll',
        () => {
            measured = null
        },
        { passive: true },
    )
    const rest = () => {
        const r = box()
        return { x: r.left + r.width * tune.rest.x, y: r.top + r.height * tune.rest.y }
    }
    const toView = (px, py) => {
        const r = box()
        const per = VIEW.width / r.width
        return { x: VIEW.x + (px - r.left) * per, y: VIEW.y + (py - r.top) * per, per }
    }

    // Springs on Svelte's integrator (per 60fps frame); none overshoot at these settings.
    const spring = (value, opts) => ({
        now: { ...value },
        last: { ...value },
        goal: { ...value },
        opts,
    })
    function step(sp, dt) {
        let settled = true
        for (const a in sp.goal) {
            const delta = sp.goal[a] - sp.now[a]
            const velocity = (sp.now[a] - sp.last[a]) / dt
            const d = (velocity + sp.opts.stiffness * delta - sp.opts.damping * velocity) * dt
            sp.last[a] = sp.now[a]
            sp.now[a] += d
            if (Math.abs(d) > 0.002 || Math.abs(delta) > 0.002) settled = false
        }
        return settled
    }
    // The lamp's pool of light on the page: drawn once, then only moved, so it never repaints.
    const pool = room ? Object.assign(document.createElement('div'), { className: 'pool' }) : null
    // The studio sweep, with its bend at her base.
    if (room)
        document.body.prepend(
            Object.assign(document.createElement('div'), { className: 'studio' }),
            pool,
        )
    const placeFloor = () => {
        const r = cat.getBoundingClientRect()
        const base = r.top + r.height * ((80.4 - VIEW.y) / VIEW.height)
        document.documentElement.style.setProperty('--floor', `${base.toFixed(1)}px`)
        document.documentElement.style.setProperty('--her', `${r.width.toFixed(1)}px`)
    }
    if (room) {
        placeFloor()
        addEventListener('resize', placeFloor)
    }
    const lamp = spring(rest(), tune.follow)
    // How she's turned: the phone's tilt rolls her (the core's 2.5D turn), lagging like goo.
    const tilt = spring({ yaw: 0, pitch: 0, lean: 0 }, { stiffness: 0.016, damping: 0.26 })
    const bodyEl = cat.querySelector('.body')

    let core = null
    // Settled once the core is in and she's herself.
    let isReady
    const ready = new Promise(done => {
        isReady = done
    })
    let frame = 0
    let active = true
    let then = 0
    const wake = () => {
        if (active && !document.hidden && !frame) frame = requestAnimationFrame(tick)
    }

    // ---- light and shadow
    // Where the lamp actually is: never straight overhead (she'd lose her shape) nor so low it
    // rakes; the angle off straight down is eased into 12…62°.
    function lampAt() {
        const r = box()
        const h = tune.height * r.width
        const cx = r.left + r.width / 2,
            cy = r.top + r.height / 2
        const dx = lamp.now.x - cx,
            dy = lamp.now.y - cy
        const d = Math.hypot(dx, dy)
        const { min, max } = tune.angle
        const deg = (Math.atan2(d, h) * 180) / Math.PI
        const soft = min + (max - min) * Math.tanh(Math.max(0, deg - min) / (max - min))
        const want = h * Math.tan(((Math.max(deg, min) === deg ? soft : min) * Math.PI) / 180)
        const k = d ? want / d : 0
        return { x: cx + (d ? dx * k : -want * 0.42), y: cy + (d ? dy * k : -want * 0.9), h }
    }

    function paintLight() {
        const r = box()
        const per = VIEW.width / r.width
        const { x, y, h } = lampAt()
        for (const l of lamps) {
            l.setAttribute('x', (VIEW.x + (x - r.left) * per).toFixed(2))
            l.setAttribute('y', (VIEW.y + (y - r.top) * per).toFixed(2))
            l.setAttribute('z', (h * per).toFixed(2))
        }
        const lift = tune.lift * r.width
        const k = lift / (h - lift)
        const sx = (r.left + r.width / 2 - x) * k
        const sy = (r.top + r.height * 0.6 - y) * k
        const len = Math.hypot(sx, sy)
        // A contact shadow that never moves grounds her; the lamp's own falls away from it.
        const key = Math.max(0.3, 0.55 - len * 0.0025)
        if (!FLAT)
            cat.style.filter = `drop-shadow(0 2px 4px rgb(0 0 0 / .45)) drop-shadow(${sx.toFixed(1)}px ${sy.toFixed(1)}px ${(6 + len * 0.5).toFixed(1)}px rgb(0 0 0 / ${key.toFixed(3)}))`
        if (pool)
            pool.style.transform = `translate3d(${(lamp.now.x - 520).toFixed(1)}px, ${(lamp.now.y - 520).toFixed(1)}px, 0)`
    }

    // ---- gaze: she holds a look, then darts; slow drift she follows smoothly. Away from the lamp.
    const gaze = {
        now: { x: 0, y: 0 },
        last: { x: 0, y: 0 },
        goal: { x: 0, y: 0 },
        opts: tune.pursuit,
        dart: null,
        held: 0,
        idle: 0,
    }
    function stepGaze(dt, ms, now) {
        const g = gaze
        const off = Math.hypot(g.goal.x - g.now.x, g.goal.y - g.now.y)
        if (!g.dart && off > tune.dart.threshold && now - g.held > tune.dart.hold) {
            g.dart = { ...g.goal }
            window.goopLog?.push([performance.now() | 0, 'dart', off.toFixed(2)])
            if (
                off > 0.6 &&
                feeling() !== 'wide' &&
                now - (g.blinked || 0) > 2000 &&
                Math.random() < 0.5
            ) {
                g.blinked = now
                blinkNow('blink')
            }
        }
        if (g.dart) {
            const a = 1 - Math.exp(-ms / tune.dart.tau)
            g.now.x += (g.dart.x - g.now.x) * a
            g.now.y += (g.dart.y - g.now.y) * a
            g.last = { ...g.now }
            if (Math.hypot(g.dart.x - g.now.x, g.dart.y - g.now.y) < 0.004) {
                g.dart = null
                g.held = now
            }
            return false
        }
        return step(g, dt)
    }
    // Small looks about while nothing's happening, and back.
    function idleDart() {
        if (!still.matches && !goo.held && !hand.on && !['asleep', 'love'].includes(feeling())) {
            const base = { ...gaze.goal }
            const s = rand(0.03, 0.07)
            gaze.goal = { x: base.x + rand(-1, 1) * s, y: base.y + rand(-1, 1) * s * 0.6 }
            if (Math.random() < 0.6)
                setTimeout(
                    () => {
                        gaze.goal = base
                        wake()
                    },
                    rand(300, 700),
                )
            wake()
        }
        gaze.idle = setTimeout(idleDart, rand(1600, 4000))
    }

    // ---- lids: every blink is a little program of (ms, how open) the face is drawn through.
    const ease = { in: u => u * u, out: u => 1 - (1 - u) ** 2.6, inout: u => u * u * (3 - 2 * u) }
    const BLINKS = {
        blink: () => [
            [0, 1],
            [75, 0, 'in'],
            [110, 0],
            [250, 1, 'out'],
        ],
        twice: () => [
            [0, 1],
            [75, 0, 'in'],
            [110, 0],
            [222, 0.8, 'out'],
            [297, 0, 'in'],
            [332, 0],
            [472, 1, 'out'],
        ],
        bat: () => [
            [0, 1],
            [40, 0.25, 'in'],
            [125, 1, 'out'],
            [165, 0.25, 'in'],
            [250, 1, 'out'],
        ],
        slow: () => [
            [0, 1],
            [220, 0.5, 'inout'],
            [440, 1, 'inout'],
            [590, 1],
            [810, 0.5, 'inout'],
            [1030, 0.25, 'inout'],
            [2230, 0.25],
            [2730, 1, 'inout'],
        ],
        sleepy: () => {
            const shut = rand(250, 700)
            return [
                [0, 1],
                [160, 0, 'in'],
                [160 + shut, 0],
                [610 + shut, 0.7, 'out'],
            ]
        },
        antic: () => [
            [0, 1],
            [60, 0.88, 'out'],
            [160, 1, 'out'],
        ],
    }
    const lid = { plan: null, at: 0, rest: 1, timer: 0 }
    function blinkNow(kind) {
        if (still.matches) return
        window.goopLog?.push([performance.now() | 0, 'blink', kind])
        lid.plan = BLINKS[kind]()
        lid.at = performance.now()
        wake()
    }
    function lidOpen(now) {
        if (!lid.plan) return lid.rest
        const t = now - lid.at,
            p = lid.plan
        if (t >= p[p.length - 1][0]) {
            const end = p[p.length - 1][1]
            lid.plan = null
            return Math.min(end, lid.rest)
        }
        let k = 1
        while (p[k][0] < t) k++
        const [t0, v0] = p[k - 1],
            [t1, v1, how] = p[k]
        const u = t1 > t0 ? (t - t0) / (t1 - t0) : 1
        return Math.min(lid.rest, v0 + (v1 - v0) * (how ? ease[how](u) : u))
    }
    function scheduleBlink() {
        clearTimeout(lid.timer)
        const f = feeling()
        const quiet = f === 'asleep' || (f === 'wide' && performance.now() - face.since < 400)
        if (!quiet) {
            const kind =
                f === 'sleepy'
                    ? 'sleepy'
                    : f === 'love'
                      ? Math.random() < 0.5
                          ? 'slow'
                          : 'blink'
                      : ['shy', 'fluster'].includes(f) && Math.random() < 0.5
                        ? 'bat'
                        : Math.random() < 0.15
                          ? 'twice'
                          : 'blink'
            blinkNow(kind)
        }
        const gap =
            f === 'sleepy'
                ? rand(1600, 3400)
                : f === 'love'
                  ? rand(4000, 7000)
                  : 1800 + 5200 * Math.random() ** 1.5
        lid.timer = setTimeout(scheduleBlink, gap)
    }

    // ---- the face
    // Her eyes are the core's, drawn the way the app draws them (filled, then stroked at the body's
    // radius times each eye's line): each sits where the core puts it, its shape scaled about its
    // middle so her calm look is exactly the pill she was drawn with.
    const EYE = {
        x: 50,
        y: 54.85,
        r: 30.9,
        mid: 0.16,
        line: 15.45,
        sx: 22.5,
        sy: 46.9,
        reachX: 2.4,
        reachY: 1.6,
    }
    // Nothing, for a row a call takes that she has none of (where she stands, what she wears).
    const NONE = new Float64Array(0)
    const face = {
        mood: 0,
        set: 1,
        shown: null,
        goal: null,
        done: true,
        // Her face's own clock (s): it runs at each mood's pace, and the core eases her eyes on it.
        clock: 0,
        names: [],
        since: 0,
        pace: 1,
        blush: null,
    }
    // How fast each mood's look comes on, against the core's own ease.
    const PACE = {
        calm: 0.55,
        shy: 1,
        love: 0.46,
        wide: 3,
        squeeze: 3.3,
        strain: 1.7,
        excited: 3,
        fluster: 2.5,
        happy: 0.86,
        peek: 1,
        sleepy: 0.25,
        asleep: 0.21,
        celebrate: 2,
        proud: 0.8,
    }
    let moodTimer = 0,
        handsTimer = 0,
        nightTimer = 0
    const feeling = () => face.names[face.mood] || 'calm'

    function feel(name, holdMs = 0, next = 'calm') {
        if (!core) return
        clearTimeout(moodTimer)
        // Any feeling but sleep means she's up: the z's stop.
        if (name !== 'asleep') shows.zs = -1
        const mood = Math.max(0, face.names.indexOf(name))
        if (mood !== face.mood) {
            window.goopLog?.push([performance.now() | 0, 'mood', name])
            playFeeling(name)
            face.set = core.face_pick('cat', mood, face.set, face.mood, Math.random(), -1)
            face.mood = mood
            face.goal = core.face_asked('cat', face.set, mood, true)
            face.done = false
            face.since = performance.now()
            face.pace = PACE[name] ?? 1
            lid.rest = name === 'sleepy' ? 0.7 : 1
            if (name === 'wide') blinkNow('antic')
            if (name === 'hmm' && !holdMs) holdMs = 2200
            wake()
        }
        if (holdMs) moodTimer = setTimeout(() => feel(next), Math.max(400, holdMs))
        handsOff()
    }

    function paintFace(now) {
        if (!face.shown) return
        // Her shapes come from the core straight on; where she looks is a slide of each eye. The
        // core's own look turns a face in perspective, which on her tall pills reads as one eye
        // pinched and the other swollen.
        const view = new Float64Array(FaceView.size)
        view[FaceView.stretch + Xy.x] = view[FaceView.stretch + Xy.y] = 1
        view[FaceView.open] = lidOpen(now)
        view[FaceView.columns] = 24
        view[FaceView.turn + Xy.x] = tilt.now.yaw
        view[FaceView.turn + Xy.y] = tilt.now.pitch
        view[FaceView.age] = view[FaceView.cryT] = view[FaceView.cry] = -1
        const d = core.face_drawn('cat', face.shown, face.mood, view)
        if (bodyEl) {
            const [sw, sh] = core.squeeze(tilt.now.yaw, tilt.now.pitch)
            bodyEl.setAttribute(
                'transform',
                `translate(50 50) scale(${sw.toFixed(4)} ${sh.toFixed(4)}) translate(-50 -50)`,
            )
            bodyScale = [sw, sh]
        }
        const slide = `translate(${(gaze.now.x * EYE.reachX).toFixed(3)} ${(gaze.now.y * EYE.reachY).toFixed(3)})`
        for (const e of eyes) e.setAttribute('transform', slide)
        face.blush = d.blush[FaceBlush.strength] > 0.01 ? d.blush : null
        // Her two eyes are the face's first two outlines; a crying face's drops follow them.
        for (let e = 0, at = 0; e < 2; e++) {
            const s = k => d.strokes[e * FaceStroke.size + k]
            const n = s(FaceStroke.points),
                mx = s(FaceStroke.midX),
                my = s(FaceStroke.midY)
            const cx = EYE.x + mx * EYE.r,
                cy = EYE.y + (my - EYE.mid) * EYE.r
            let path = ''
            for (let k = 0; k < n; k++) {
                const p = (at + k) * FacePoint.size
                const px = cx + (d.points[p + FacePoint.x] - mx) * EYE.sx
                const py = cy + (d.points[p + FacePoint.y] - my) * EYE.sy
                path += `${k ? 'L' : 'M'}${px.toFixed(2)} ${py.toFixed(2)}`
            }
            at += n
            const w = Math.max(0, s(FaceStroke.line)) * EYE.line
            // A bad number from the core would blank her eye; keep the last good one instead.
            if (!Number.isFinite(w) || path.includes('NaN')) continue
            socks[e].setAttribute('d', n ? path + 'Z' : '')
            socks[e].setAttribute('stroke-width', (w + 1.1).toFixed(2))
            golds[e].setAttribute('d', n ? path + 'Z' : '')
            golds[e].setAttribute('stroke-width', w.toFixed(2))
        }
    }

    function stepFace(ms) {
        if (face.done) return true
        face.clock += (ms / 1000) * face.pace
        face.shown = core.face_eyes(face.goal, face.clock, false)
        face.done = !core.face_moving(face.clock)
        return face.done
    }

    // ---- what comes off her: the core's marks, drawn the app's way, in her gold
    // What comes off her is drawn on its own sheet over her, so a heart drifting never makes the
    // browser relight her.
    const sheet = document.createElementNS(SVG, 'svg')
    sheet.setAttribute('viewBox', cat.getAttribute('viewBox'))
    sheet.setAttribute('class', 'marks')
    sheet.setAttribute('aria-hidden', 'true')
    const stage = document.createElement('div')
    stage.className = 'stage'
    cat.replaceWith(stage)
    stage.append(cat, sheet)
    const layer = sheet
    let drawn = ''
    const shows = { feeling: -1, from: 0, until: 0, zs: -1, sweat: -1 }
    let ink = null
    function emanate(name, seconds) {
        if (!core) return
        window.goopLog?.push([performance.now() | 0, 'marks', name])
        shows.feeling = core.feelings().indexOf(name)
        shows.from = performance.now() / 1000
        shows.until = shows.from + seconds
        wake()
    }
    function heart(x, y, s, k) {
        const w = s * k.wide
        return (
            `M${x} ${y + s * k.tip}C${x - s * k.handle[0]} ${y + s * k.handle[1]} ${x - w} ${y + s * k.shoulder} ${x - w} ${y - s * k.waist}` +
            `A${s * k.lobe[2]} ${s * k.lobe[2]} 0 0 1 ${x} ${y - s * k.waist}A${s * k.lobe[2]} ${s * k.lobe[2]} 0 0 1 ${x + w} ${y - s * k.waist}` +
            `C${x + w} ${y + s * k.shoulder} ${x + s * k.handle[0]} ${y + s * k.handle[1]} ${x} ${y + s * k.tip}Z`
        )
    }
    function paintMarks(nowS) {
        const live = shows.feeling >= 0 && nowS < shows.until
        if (!live && shows.zs < 0 && shows.sweat < 0 && !face.blush) {
            if (drawn) {
                layer.replaceChildren()
                drawn = ''
            }
            return true
        }
        const act = live
            ? core.emote(shows.feeling, nowS - shows.from, shows.until - nowS, nowS)
            : core.emote(-1, 0, 0, nowS)
        act[ActRow.mood] = face.mood
        if (shows.zs >= 0) act[ActRow.zs] = nowS - shows.zs
        if (shows.sweat >= 0) act[ActRow.sweat] = nowS - shows.sweat
        // Marks are asked for at an app goop's size (one of the app's points is a CSS pixel here)
        // so hearts and z's are the app's own size; only where they sit is spread out to her
        // outline, which is many goops across.
        const pt = VIEW.width / box().width
        const small = GOOP_RADIUS * pt,
            spread = 30.2 / small
        const m = core.act_marks('cat', act, NONE, 50, 50, small, pt, 1, 1, NONE, still.matches)
        const spreadOut = (i, k) => (m[i + k] = 50 + (m[i + k] - 50) * spread)
        for (let i = 0; i + Mark.size <= m.length; i += Mark.size) {
            spreadOut(i, Mark.at + Xy.x)
            spreadOut(i, Mark.at + Xy.y)
            // A line's far end is a place too.
            if (m[i + Mark.kind] === 1) {
                spreadOut(i, Mark.a)
                spreadOut(i, Mark.b)
            }
        }
        let out = ''
        // Her blush, from the face: soft pink on the leather under each eye.
        if (face.blush) {
            const blush = k => face.blush[k]
            const [b, cw, ch] = [blush(FaceBlush.strength), blush(FaceBlush.w), blush(FaceBlush.h)]
            for (const [x, y] of [
                [blush(FaceBlush.leftX), blush(FaceBlush.leftY)],
                [blush(FaceBlush.rightX), blush(FaceBlush.rightY)],
            ]) {
                out += `<ellipse cx="${(EYE.x + x * EYE.r).toFixed(2)}" cy="${(EYE.y + (y - EYE.mid) * EYE.r).toFixed(2)}" rx="${(cw * EYE.r).toFixed(2)}" ry="${(ch * EYE.r).toFixed(2)}" fill="url(#blush)" opacity="${Math.min(1, b).toFixed(3)}"/>`
            }
        }
        for (let i = 0; i + Mark.size <= m.length; i += Mark.size) {
            const at = k => m[i + k]
            const [kind, tint, a, x, y] = [
                Mark.kind,
                Mark.tint,
                Mark.alpha,
                Mark.at + Xy.x,
                Mark.at + Xy.y,
            ].map(at)
            const [s, p6, p7, p8, lw, all] = [
                Mark.a,
                Mark.b,
                Mark.c,
                Mark.d,
                Mark.width,
                Mark.fade,
            ].map(at)
            const fill = ink[tint] || ink[0]
            const op = `opacity="${(a * all).toFixed(3)}"`
            const paint = lw
                ? `fill="none" stroke="${fill}" stroke-width="${lw.toFixed(2)}" stroke-linecap="round" stroke-linejoin="round"`
                : `fill="${fill}"`
            let d = ''
            if (kind === 0) {
                out += `<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="${s.toFixed(2)}" ${paint} ${op}/>`
                continue
            }
            if (kind === 1) d = `M${x} ${y}L${s} ${p6}`
            else if (kind === 2) d = heart(x, y, s, look.heart)
            else if (kind === 3) {
                const pts = [
                    [1, 0],
                    [0, 1],
                    [-1, 0],
                    [0, -1],
                ]
                d = `M0 ${-s}` + pts.map(([u, v]) => `Q0 0 ${u * s} ${v * s}`).join('')
                out += `<path d="${d}" transform="translate(${x} ${y}) rotate(${p7 ? (p6 * 180) / Math.PI : 0})" ${paint} ${op}/>`
                continue
            } else if (kind === 4)
                d = `M${x - s} ${y - s}L${x + s} ${y - s}L${x - s} ${y + s}L${x + s} ${y + s}`
            else if (kind === 5) {
                const t = look.tear
                d = `M${x} ${y - s * t.top}Q${x + s * t.wide} ${y + s * t.low} ${x} ${y + s}Q${x - s * t.wide} ${y + s * t.low} ${x} ${y - s * t.top}Z`
            } else if (kind === 6 || kind === 7 || kind === 9) {
                out += `<ellipse cx="${x}" cy="${y}" rx="${s}" ry="${p6}" transform="rotate(${kind === 9 ? (p7 * 180) / Math.PI : 0} ${x} ${y})" ${kind === 6 ? `fill="none" stroke="url(#film)" stroke-width="${lw}"` : kind === 7 ? 'fill="url(#glow)"' : paint} ${op}/>`
                continue
            } else if (kind === 8) {
                d = Array.from({ length: 9 }, (_, n) => {
                    const t = Math.PI * (p7 + (p8 * n) / 8)
                    return `${n ? 'L' : 'M'}${(x + Math.cos(t) * s).toFixed(2)} ${(y + Math.sin(t) * p6).toFixed(2)}`
                }).join('')
            } else continue
            out += `<path d="${d}" ${paint} ${op}/>`
        }
        const changed = out !== drawn
        if (changed) {
            layer.innerHTML = out
            drawn = out
        }
        return !live && shows.zs < 0 && shows.sweat < 0 && !changed
    }
    let look = null
    // How big a goop is on the desktop, in points: what the app's marks are sized for.
    const GOOP_RADIUS = 30

    // ---- little goo things: a baby drop, a sleep bubble, confetti
    // All drawn on one canvas over her (in Display P3, so her red stays as vivid as her body):
    // things that move every frame cost a canvas almost nothing, and a hundred SVG shapes a lot.
    const fxCanvas = document.createElement('canvas')
    fxCanvas.className = 'fx'
    stage.insertBefore(fxCanvas, sheet)
    const fx = fxCanvas.getContext('2d', { colorSpace: 'display-p3' }) || fxCanvas.getContext('2d')
    // The babies' bodies: goop shapes of the app's own, drawn the way the app draws one on the flat
    // (www/goo/flat.js: the core's pieces melted by its own goo shader). Their faces go on
    // the canvas over this one.
    const babyCanvas = document.createElement('canvas')
    babyCanvas.className = 'fx behind'
    const babyPenCanvas = document.createElement('canvas')
    babyPenCanvas.className = 'fx behind'
    stage.insertBefore(babyCanvas, cat)
    stage.insertBefore(babyPenCanvas, cat)
    const babyPen =
        babyPenCanvas.getContext('2d', { colorSpace: 'display-p3' }) ||
        babyPenCanvas.getContext('2d')
    const FX_SPAN = 4.4
    function sizeFx() {
        const w = cat.getBoundingClientRect().width * FX_SPAN,
            dpr = Math.min(2, devicePixelRatio || 1)
        for (const c of [fxCanvas, babyCanvas, babyPenCanvas]) {
            c.width = Math.round(w * dpr)
            c.height = Math.round(w * dpr)
            c.style.width = c.style.height = `${w}px`
        }
        fxCanvas.dpr = dpr
        const k = (w * dpr) / (VIEW.width * FX_SPAN),
            half = (FX_SPAN - 1) / 2
        fxCanvas.view = [k, -(VIEW.x - VIEW.width * half) * k, -(VIEW.y - VIEW.height * half) * k]
    }
    sizeFx()
    addEventListener('resize', sizeFx)
    // Her inks, resolved once to plain colours: her own, it taken toward white, and the app's
    // goop palette (its hexes drawn as P3, as the app draws them).
    let inks = null
    function resolveInks() {
        const probe = document.createElement('i')
        document.body.append(probe)
        const read = c => {
            probe.style.color = c
            return getComputedStyle(probe).color
        }
        inks = {
            body: read('var(--goo)'),
            light: read('color-mix(in oklab, var(--goo), #fff 35%)'),
            eye: read('var(--eye)'),
        }
        // What the babies sit on, for the rim a goop wears when its colour is lost against it.
        inks.behind = (
            getComputedStyle(document.body).backgroundColor.match(/[\d.]+/g) || [250, 250, 252]
        )
            .slice(0, 3)
            .map(v => +v / 255)
        probe.remove()
        inks.party = [
            '00E8C6',
            'FF3355',
            '2E6BFF',
            '1FD65F',
            'FFC300',
            '8A3BFF',
            'FF4FB8',
            'FF7A12',
        ].map(
            h =>
                `color(display-p3 ${[0, 2, 4].map(k => (parseInt(h.slice(k, k + 2), 16) / 255).toFixed(3)).join(' ')})`,
        )
    }
    // A view point (her units) from a screen point.
    const CHIN = { x: 50, y: 80.4 }
    const FLOOR = 84
    // How fast a loose drop falls (her units a second, each second).
    const FALL = 220
    const disc = (x, y, r, fill, alpha = 1) => {
        fx.globalAlpha = alpha
        fx.fillStyle = fill
        fx.beginPath()
        fx.arc(x, y, Math.max(0, r), 0, Math.PI * 2)
        fx.fill()
    }
    // Goo pulled out between two points, as the core lays a strand: a webbed root, a neck that
    // thins as it's pulled past its rest, a round end.
    function neck(ax, ay, ra, bx, by, rb, fill, pen = fx) {
        const sd = core.strand(ax, ay, ra, bx, by, rb, 3, 0, 0, 0.35, 0.2)
        const thin = sd[7],
            vx = sd[9],
            vy = sd[10]
        const w0 = Math.max(0.35, Math.min(ra, rb) * thin)
        pen.fillStyle = fill
        pen.globalAlpha = 1
        const L = [],
            R = []
        for (let q = 0; q <= 16; q++) {
            const u = q / 16,
                w = 1 - u
            const x = w * w * ax + 2 * w * u * vx + u * u * bx,
                y = w * w * ay + 2 * w * u * vy + u * u * by
            const tx = 2 * w * (vx - ax) + 2 * u * (bx - vx),
                ty = 2 * w * (vy - ay) + 2 * u * (by - vy)
            const l = Math.hypot(tx, ty) || 1
            const h = Math.max(w0, ra * (1 - u) ** 3, rb * u ** 3)
            L.push(x - (ty / l) * h, y + (tx / l) * h)
            R.push(x + (ty / l) * h, y - (tx / l) * h)
        }
        pen.beginPath()
        pen.moveTo(L[0], L[1])
        for (let q = 2; q < L.length; q += 2) pen.lineTo(L[q], L[q + 1])
        for (let q = R.length - 2; q >= 0; q -= 2) pen.lineTo(R[q], R[q + 1])
        pen.closePath()
        pen.fill()
    }

    // A baby drop: hold her stretched at her limit and the tip of her goo pinches off. It's still
    // tied to her by a strand that thins and lets go as she springs back; then it falls, lands,
    // waddles home and melts back into her.
    const babies = []
    const specks = []
    // How long a hand holds her at her limit before the tip lets go: about two panics' worth.
    const PINCH_HOLD = 1500
    // ---- sound: the app's own sounds, as the core makes them (goo-core `sound_render`: a cue's
    // bubbles mixed to samples), played through Web Audio. Browsers only let a page make sound
    // once it's been touched, so the first touch or key opens it. Never chatty, as in the app: the
    // same cue again within a beat is let go, and a feeling's sound waits a while after another.
    const SOUND = { again: 90, feelings: 600 }
    const FEELING_CUE = {
        happy: 'happy',
        excited: 'excited',
        celebrate: 'excited',
        love: 'love',
        wide: 'surprised',
        shy: 'shy',
        proud: 'proud',
        sleepy: 'sleepy',
        asleep: 'sleepy',
        scanning: 'swing',
    }
    let ears = null
    const played = {}
    function listen() {
        if (!ears) {
            try {
                ears = new AudioContext()
            } catch {
                return
            }
        }
        if (ears.state === 'suspended') ears.resume().catch(() => {})
    }
    for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, listen, { capture: true })
    function play(cue, force = 0.5) {
        const goo = flatModules?.goo
        if (!cue || !ears || ears.state !== 'running' || !goo?.sound_render) return
        const now = performance.now()
        if (now - (played[cue] || 0) < SOUND.again) return
        played[cue] = now
        const pcm = goo.sound_render(
            cue,
            Math.max(0, Math.min(1, force)),
            Math.random(),
            ears.sampleRate,
        )
        if (!pcm.length) return
        const buffer = ears.createBuffer(1, pcm.length, ears.sampleRate)
        buffer.copyToChannel(pcm, 0)
        const voice = ears.createBufferSource()
        voice.buffer = buffer
        voice.connect(ears.destination)
        voice.start()
    }
    function playFeeling(name) {
        const now = performance.now()
        if (!FEELING_CUE[name] || now - (played.feeling || 0) < SOUND.feelings) return
        played.feeling = now
        play(FEELING_CUE[name])
    }

    // The flat renderer, once the core and it are in; each baby is any of the app's shapes, in a
    // colour of its own the way the app picks one for a goop budded off another.
    const MAMA = '#FF3355'
    let flat = null,
        markIt = null,
        flatModules = null
    const SCENE = {}
    function babyKit() {
        if (flat || !flatModules) return flat
        const gl = babyCanvas.getContext('webgl2', { antialias: false, premultipliedAlpha: true })
        if (!gl) return null
        if ('drawingBufferColorSpace' in gl) gl.drawingBufferColorSpace = 'display-p3'
        const { goo } = flatModules
        try {
            flat = flatModules.flats(gl, goo)
            markIt = flatModules.marker(goo)
        } catch {
            return null
        }
        flat.gl = gl
        flat.goo = goo
        flat.ids = goo.all_ids()
        goo.act_scenes().forEach((name, k) => {
            SCENE[name] = k
        })
        // A budded goop's colour, as the app picks it from its Vivid palette (hers is its red).
        flat.bud = out => {
            const hex = goo.bud_colour(out, MAMA, Math.random())
            return { hex, rgb: [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255) }
        }
        return flat
    }
    // The band between her and a baby, by the app's own rules (goo-core motion): it holds until
    // it's drawn past the snap distance, then snaps into a tail on each side that springs back into
    // its drop; coming home, it reaches out from her once the baby is near and draws it in. The app
    // measures in points, a loose goop `motion_radius(1)` of them across its radius.
    const pts = b => core.motion_radius(1) / b.born
    // Her body as it's drawn now: turned, she's squeezed about her middle, so a point on her shape
    // as it rests is here on her as she is.
    let bodyScale = [1, 1]
    const onHerNow = p => ({ x: 50 + (p.x - 50) * bodyScale[0], y: 50 + (p.y - 50) * bodyScale[1] })
    const atRest = p => ({ x: 50 + (p.x - 50) / bodyScale[0], y: 50 + (p.y - 50) / bodyScale[1] })
    const bandEnd = b =>
        onHerNow(
            b.band.from
                ? {
                      x: b.band.from.at.x + b.band.from.pos.x,
                      y: b.band.from.at.y + b.band.from.pos.y,
                  }
                : edgeAt(b.band.spot),
        )
    // How fast a band let go slips back into her (its length a second).
    const BAND_BACK = 5
    // How far inside her edge a band's root sits (her units).
    const TUCK = 4.5
    function snapped(b, a) {
        const k = pts(b)
        const n = core.motion_neck(
            Float64Array.of(b.x * k, b.y * k),
            Float64Array.of(a.x * k, a.y * k),
            false,
            4.2 * k,
            b.r * k,
        )
        if (!n.length) return false
        const [ux, uy] = [n[Snapped.way + Xy.x], n[Snapped.way + Xy.y]]
        // Her tail points out the way it went; the baby's points back along it.
        b.tails = [
            {
                on: 'her',
                spot: edgeSpot(atRest(a).x, atRest(a).y),
                ux,
                uy,
                len: n[Snapped.sourceLength] / k,
                w: n[Snapped.sourceWidth] / k,
                v: 0,
            },
            {
                on: 'baby',
                ux: -ux,
                uy: -uy,
                len: n[Snapped.length] / k,
                w: n[Snapped.width] / k,
                v: 0,
            },
        ]
        return true
    }
    // A band holds her at a spot on her edge, not a place: the spot nearest a point (on her rest
    // outline), and where that spot is on her now, however she's pulled, tucked a little inside
    // her edge so the band grows out of her.
    function edgeSpot(x, y) {
        if (!outline) return -1
        let best = 0,
            d0 = Infinity
        outline.forEach(([qx, qy], i) => {
            const d = (qx - x) ** 2 + (qy - y) ** 2
            if (d < d0) {
                d0 = d
                best = i
            }
        })
        return best
    }
    function edgeAt(i) {
        const at = shapeNow || outline
        if (!at || i < 0) return { x: 50, y: CHIN.y - 2 }
        const n = at.length,
            p = at[i],
            a = at[(i - 1 + n) % n],
            c = at[(i + 1) % n]
        // In along her edge's own inward side (her outline runs one way round, so that's one side
        // of its tangent, the side her middle is on at rest).
        let nx = -(c[1] - a[1]),
            ny = c[0] - a[0]
        const l = Math.hypot(nx, ny) || 1,
            r = outline[i]
        if (nx * (50 - r[0]) + ny * (56 - r[1]) < 0) {
            nx = -nx
            ny = -ny
        }
        return { x: p[0] + (nx / l) * TUCK, y: p[1] + (ny / l) * TUCK }
    }
    const edgeNear = (x, y) => edgeAt(edgeSpot(x, y))
    // A baby off her at (x, y), going (ux, uy), tied to her by `band`: any of the app's shapes, in
    // a colour of its own. It plops off clear of her, thrown out its own side far enough to land on
    // the floor beside her, `further` past that.
    // Whether a point (her units) is inside her, by her rest outline.
    function insideHer(px, py) {
        if (!outline) return false
        let inside = false
        for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
            const [xi, yi] = outline[i],
                [xj, yj] = outline[j]
            if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi)
                inside = !inside
        }
        return inside
    }
    function bud(x, y, ux, uy, band, only = null, further = 0) {
        // Never born hidden behind her: from inside her, it comes out at her edge on its side.
        y = Math.min(y, FLOOR - 6)
        if (insideHer(x, y)) {
            const out = Math.sign(x - 50) || (Math.random() < 0.5 ? -1 : 1)
            for (let k = 0; k < 60 && insideHer(x, y); k++) x += out
            x += out * 5
        }
        const kit = babyKit(),
            id = kit ? (only ?? kit.ids[Math.floor(Math.random() * kit.ids.length)]) : null
        const colour = kit
            ? kit.bud([MAMA, ...babies.filter(b => b.hex).map(b => b.hex)])
            : { hex: MAMA, rgb: RED }
        const r = 5,
            vy = uy * 12 - 8
        const side = Math.sign(x - 50) || (Math.random() < 0.5 ? -1 : 1),
            land = 50 + side * (33 + r + further)
        const drop = Math.max(0, FLOOR - r - y),
            T = (-vy + Math.sqrt(vy * vy + 2 * FALL * drop)) / FALL || 0.3
        // Already past where it would land (a long pull's tip), it just drops, rather than being
        // flung further from her.
        const past = (x - land) * side > 0
        const vx = past ? side * 4 : side * Math.max(side * ux * 12, (side * (land - x)) / T)
        babies.push({
            id,
            hex: colour.hex,
            rgb: colour.rgb,
            life: new Float64Array(0),
            at: performance.now(),
            x,
            y,
            vx,
            vy,
            r,
            born: r,
            phase: 'fall',
            squash: 1,
            band,
            tails: [],
        })
    }
    function pinch(g, only = null) {
        const len = Math.hypot(g.pos.x, g.pos.y) || 1,
            ux = g.pos.x / len,
            uy = g.pos.y / len
        bud(g.at.x + g.pos.x + ux * 2, g.at.y + g.pos.y + uy * 2, ux, uy, { from: g, on: 1 }, only)
        play('snap', 0.75)
        release(g)
        // Wide at first, then eyes open on it while she watches it go.
        feel('wide', 600, 'calm')
        float('surprised', 0.5)
        wake()
    }
    // Shaken (the phone, hard): she's thrilled, and confetti flies.
    function shaken() {
        if (feeling() === 'asleep') shows.zs = -1
        feel('celebrate', 1400, 'happy')
        float('excited', 1)
        party()
        wake()
    }
    function pop(x, y, r, fill) {
        for (let q = 0; q < 7; q++) {
            const a = (q / 7) * Math.PI * 2 + Math.random() * 0.5,
                v = 18 + Math.random() * 14
            specks.push({
                x,
                y,
                vx: Math.cos(a) * v,
                vy: Math.sin(a) * v - 6,
                r: r * (0.18 + Math.random() * 0.12),
                life: 1,
                fill,
            })
        }
        wake()
    }

    // The sleep bubble: while she's asleep it swells and shrinks with her breath. Tap it and it
    // pops, and she wakes with a start.
    const bubble = { on: 0, at: { x: 86, y: 56 } }

    // Confetti: drops of goo in the app's party colours, that fly, fall, splat into tiny puddles
    // on the floor and drain away.
    const confetti = []
    // How long a landed bit of confetti takes to drain away (s), after it has rested.
    const DRAIN = 1.4
    function party() {
        if (!inks) resolveInks()
        for (let q = 0; q < 46; q++) {
            const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4,
                v = 60 + Math.random() * 70
            confetti.push({
                x: 50 + (Math.random() - 0.5) * 20,
                y: 30,
                vx: Math.cos(a) * v,
                vy: Math.sin(a) * v,
                r: 1.1 + Math.random() * 1.3,
                fill: inks.party[q % inks.party.length],
                landed: 0,
            })
        }
        wake()
    }

    // A baby's waddle home: how fast (her units a second), steps a second, how high each hops (her
    // units) and how far it rocks side to side (a turn).
    const WADDLE = 8,
        WADDLE_STEPS = 2.6,
        WADDLE_HOP = 1.1,
        WADDLE_ROCK = 0.3
    // How much room a baby keeps round itself, in radii.
    const BABY_ROOM = 1.15
    // The longest a baby may take getting home (s).
    const HOME_AT_MOST = 6
    // Smitten with the cursor on her email: how low her lids go, how far she turns and bows to it,
    // and how often the hearts come (ms).
    const FLIRT = { lids: 0.62, turn: 0.6, bow: 0.35, every: 1300 }
    const flirt = { on: false, beat: 0 }
    // Where she looks from, and whether she's watching a new baby.
    const HER = { x: 50, y: 52 }
    // How squashed a baby is `t` seconds after it lands, from the frame it lands on.
    const landed = t => 1 - 0.35 * Math.max(0, 1 - t / 0.35)
    const justOut = b => b.phase === 'fall' || b.phase === 'land'
    // How far round she and a baby turn to look at each other (the core's 2.5D turn).
    const LOOK_YAW = 0.6
    let watching = false
    // A slow frame is caught up in short steps, so confetti and drops keep real time under load
    // rather than slowing with the frame rate; a long gap (a hidden tab) catches up a quarter
    // second at most.
    function stepFx(ms) {
        let settled = true
        for (let left = Math.min(ms, 250) / 1000; left > 1e-6; left -= 0.05)
            settled = fxStep(Math.min(0.05, left)) && settled
        return settled
    }
    function fxStep(s) {
        let busy = false
        // babies: let go of her, fall, land, waddle home, melt in
        for (const b of babies) {
            busy = true
            // Any band drawn past the snap distance lets go, but the one drawing it in.
            if (b.band?.back) {
                b.band.on -= s * BAND_BACK
                if (b.band.on <= 0) b.band = null
            } else if (b.band && b.phase !== 'melt' && snapped(b, bandEnd(b))) {
                b.band = null
                play('snap', 0.4)
            }
            if (b.tails.length) {
                const k = pts(b),
                    sprung = core.motion_tails(
                        Float64Array.from(b.tails.flatMap(t => [t.len * k, t.v * k, 0])),
                        s,
                    )
                b.tails.forEach((t, q) => {
                    const at = q * TailSpring.size
                    t.len = sprung[at + TailSpring.length] / k
                    t.v = sprung[at + TailSpring.speed] / k
                    t.gone = sprung[at + TailSpring.bare] === 1
                })
                b.tails = b.tails.filter(t => !t.gone)
            }
            if (b.phase === 'fall') {
                b.vy += FALL * s
                b.x += b.vx * s
                b.y += b.vy * s
                if (b.y + b.r >= FLOOR) {
                    b.y = FLOOR - b.r
                    b.phase = 'land'
                    b.t = 0
                    b.squash = landed(0)
                    b.cut = true
                    b.at = performance.now()
                    play('drip', Math.min(1, Math.abs(b.vy) / 160))
                    // Down, it's its own: a band still holding it lets go and slips back into her. Only
                    // her reaching for it later ties them again.
                    if (b.band) {
                        const g = b.band.from
                        b.band = {
                            spot: g ? edgeSpot(g.at.x + g.pos.x, g.at.y + g.pos.y) : b.band.spot,
                            on: 1,
                            back: true,
                        }
                        play('snap', 0.3)
                    }
                }
            } else if (b.phase === 'land') {
                b.t += s
                b.squash = landed(b.t)
                // Down, it has a moment to itself (a look round) before it heads home.
                if (b.t > 1.8) {
                    b.phase = 'home'
                    b.t = 0
                    b.at = performance.now()
                }
            } else if (b.phase === 'home') {
                b.t += s
                // Walking back to her, or to where its band still holds her. Near enough (the app's reach
                // for a goop being moved), she reaches a band out for it, and once it's hold, draws it in.
                const to = b.band ? bandEnd(b) : onHerNow(edgeNear(b.x, b.y)),
                    dir = Math.sign(to.x - b.x)
                const near =
                    Math.hypot(to.x - b.x, to.y - b.y) < core.motion_snap_distance(true) / pts(b)
                // Still tied, it's reeled in once it's under where the band holds her; and however it's
                // placed, it's never more than a few seconds on its way before she draws it in.
                const under = Math.abs(to.x - b.x) < 1.5,
                    overdue = b.t > HOME_AT_MOST
                if (!b.band && (near || overdue)) b.band = { spot: edgeSpot(b.x, b.y), on: 0 }
                if (b.band) b.band.on = Math.min(1, b.band.on + s * 4)
                if (b.band && b.band.on >= 1 && (near || under || overdue)) {
                    b.phase = 'melt'
                    b.t = 0
                    b.at = performance.now()
                    b.hop = b.rock = 0
                    b.squash = 1
                } else {
                    // A waddle: little steps, rocking side to side, a hop and a squash on each.
                    const step = b.t * WADDLE_STEPS * Math.PI,
                        lift = Math.abs(Math.sin(step))
                    b.x += dir * WADDLE * s * (0.35 + 0.65 * lift)
                    b.hop = lift * lift * WADDLE_HOP
                    b.rock = Math.sin(step) * WADDLE_ROCK
                    b.squash = 1 - 0.14 * (1 - lift)
                }
            } else if (b.phase === 'melt') {
                // Drawn in along the band, giving itself to her as it goes.
                const into = b.band ? bandEnd(b) : onHerNow(edgeNear(b.x, b.y))
                b.t += s
                b.x += (into.x - b.x) * Math.min(1, s * 3.2)
                b.y += (into.y - b.y) * Math.min(1, s * 3.2)
                b.r *= Math.exp(-s * 3)
                if (b.r < 0.25) {
                    b.gone = true
                    play('home')
                    feel('happy', 1400)
                    blinkNow('twice')
                }
            }
        }
        for (let q = babies.length - 1; q >= 0; q--) if (babies[q].gone) babies.splice(q, 1)
        // No two babies ever overlap: any pair too close push apart (along the floor once down). One
        // being drawn in holds its line and the others make way.
        for (let i = 0; i < babies.length; i++)
            for (let j = i + 1; j < babies.length; j++) {
                const a = babies[i],
                    c = babies[j]
                let dx = c.x - a.x,
                    dy = c.y - a.y,
                    d = Math.hypot(dx, dy)
                const room = (a.r + c.r) * BABY_ROOM
                if (d >= room) continue
                if (d < 0.01) {
                    dx = Math.random() - 0.5
                    dy = 0
                    d = Math.abs(dx) || 0.01
                }
                const ux = dx / d,
                    uy = dy / d,
                    over = room - d
                const ka = a.phase === 'melt' ? 0 : c.phase === 'melt' ? 1 : 0.5,
                    kc = 1 - ka
                if (a.phase === 'melt' && c.phase === 'melt') continue
                a.x -= ux * over * ka
                c.x += ux * over * kc
                if (a.phase === 'fall') a.y -= uy * over * ka
                if (c.phase === 'fall') c.y += uy * over * kc
            }
        // A baby just out: she watches it, the newest one, until it heads home.
        const fresh = babies.filter(justOut).at(-1)
        if (fresh) {
            const dx = fresh.x - HER.x,
                dy = fresh.y - HER.y,
                l = Math.hypot(dx, dy) || 1
            gaze.goal = {
                x: Math.sign(dx) * 0.95,
                y: Math.max(-0.6, Math.min(0.8, (dy / l) * 1.2)),
            }
            // Her face rides round toward it, and dips if it's below her.
            tilt.goal = {
                yaw: LOOK_YAW * Math.sign(dx) * Math.min(1, Math.abs(dx) / 30),
                pitch: Math.max(-0.3, Math.min(0.3, (dy / l) * 0.35)),
                lean: 0,
            }
            watching = true
        } else if (watching) {
            watching = false
            gaze.goal = { x: 0, y: 0 }
            tilt.goal = { yaw: 0, pitch: 0, lean: 0 }
        }
        // specks fly and fade
        for (const p of specks) {
            busy = true
            p.vy += 90 * s
            p.x += p.vx * s
            p.y += p.vy * s
            p.life -= s * 2.6
        }
        for (let q = specks.length - 1; q >= 0; q--) if (specks[q].life <= 0) specks.splice(q, 1)
        // confetti flies, falls, splats, drains
        for (const p of confetti) {
            busy = true
            if (!p.landed) {
                p.vy += 160 * s
                p.vx *= 1 - s * 0.6
                p.x += p.vx * s
                p.y += p.vy * s
                if (p.y >= FLOOR + 3 && p.vy > 0) {
                    p.y = FLOOR + 3 + Math.random() * 6
                    p.landed = 0.001
                }
            } else p.landed += s
        }
        for (let q = confetti.length - 1; q >= 0; q--)
            if (confetti[q].landed > rests + DRAIN) confetti.splice(q, 1)
        // the sleep bubble follows her sleep
        const asleep = feeling() === 'asleep'
        bubble.on += ((asleep ? 1 : 0) - bubble.on) * Math.min(1, s * 2)
        if (bubble.on > 0.01) busy = true
        else bubble.on = 0
        return !busy
    }

    // Each baby as the app draws that goop: its scene for what it's doing (falling, walking home,
    // melting in), squashed as it lands, in its own colour; its face on the fx pen over it.
    const BEHIND = [0.985, 0.985, 0.99],
        RED = [1, 0.2, 0.333]
    const PHASE_SCENE = { fall: 'surprised', land: 'idle', home: 'idle', melt: 'love, wave' }
    let babiesDrawn = false,
        babyClock = 0
    function paintBabies(time) {
        const kit = flat
        if (!kit) return
        const gl = kit.gl,
            W = babyCanvas.width,
            H = babyCanvas.height
        if (babiesDrawn || babies.length) {
            gl.viewport(0, 0, W, H)
            gl.clearColor(0, 0, 0, 0)
            gl.clear(gl.COLOR_BUFFER_BIT)
        }
        babiesDrawn = babies.length > 0
        const dt = babyClock ? Math.min(0.05, (time - babyClock) / 1000) : 0
        babyClock = time
        const [k, ox, oy] = fxCanvas.view,
            dpr = fxCanvas.dpr || 1
        babyPen.setTransform(1, 0, 0, 1, 0, 0)
        babyPen.clearRect(0, 0, W, H)
        if (!babies.length) return
        babyPen.setTransform(k, 0, 0, k, ox, oy)
        // Bands and tails, her colour at her end and the baby's own at its end.
        for (const b of babies) {
            const own = b.hex
                ? `color(display-p3 ${b.rgb.map(v => v.toFixed(3)).join(' ')})`
                : inks.body
            b.ramp ??= [0.25, 0.5, 0.75].map(k => melted(own, k))
            const blend = (ax, ay, bx, by) => {
                const g = babyPen.createLinearGradient(ax, ay, bx, by)
                g.addColorStop(0.3, inks.body)
                b.ramp.forEach((c, q) => g.addColorStop(0.3 + (0.55 * (q + 1)) / 4, c))
                g.addColorStop(0.85, own)
                return g
            }
            if (b.band) {
                const a = bandEnd(b),
                    on = b.band.on
                // Reaching out, the band runs from her only as far as it's got.
                const bx = a.x + (b.x - a.x) * on,
                    by = a.y + (b.y - a.y) * on
                neck(
                    a.x,
                    a.y,
                    4.2,
                    bx,
                    by,
                    on < 1 ? 1.2 : b.r * 0.75,
                    blend(a.x, a.y, b.x, b.y),
                    babyPen,
                )
            }
            for (const t of b.tails) {
                const root = t.on === 'her' ? onHerNow(edgeAt(t.spot)) : b,
                    ax = root.x,
                    ay = root.y,
                    base = t.on === 'her' ? inks.body : own
                neck(
                    ax,
                    ay,
                    Math.max(0.4, t.w),
                    ax + t.ux * Math.max(0, t.len),
                    ay + t.uy * Math.max(0, t.len),
                    Math.max(0.35, t.w * 0.35),
                    base,
                    babyPen,
                )
            }
        }
        babyPen.setTransform(1, 0, 0, 1, 0, 0)
        babyPen.globalAlpha = 1
        for (const b of babies) {
            if (!b.id || b.r < 0.3) continue
            const act = Float64Array.from(
                kit.goo.solid_doing(
                    b.id,
                    0,
                    SCENE[PHASE_SCENE[b.phase]] ?? 0,
                    (time - b.at) / 1000,
                ),
            )
            const sq = b.squash ?? 1
            act[ActRow.stretch + Xy.x] /= Math.sqrt(sq)
            act[ActRow.stretch + Xy.y] *= sq
            // The frame it lands its squash steps in, a cut: the core shows it on from where its body
            // was (`rig::Live`), rather than taking the step for how fast it moves.
            if (b.cut) {
                act[ActRow.cut] = 1
                b.cut = false
            }
            // Just out, it looks back up at her.
            let orbit = [b.rock || 0, 0]
            if (justOut(b)) {
                const dx = HER.x - b.x,
                    dy = HER.y - b.y,
                    l = Math.hypot(dx, dy) || 1
                act[ActRow.look + Xy.x] = Math.sign(dx)
                act[ActRow.look + Xy.y] = Math.max(-1, (dy / l) * 1.4)
                orbit = [LOOK_YAW * Math.sign(dx), Math.max(-0.35, (dy / l) * 0.4)]
            }
            b.life = kit.live(b.id, b.life, act, dt, Math.random(), false)
            const x = b.x * k + ox,
                y = (b.y - (b.hop || 0)) * k + oy,
                r = b.r * k,
                reach = Math.ceil(r * 3.2)
            const x0 = Math.max(0, Math.floor(x - reach)),
                y0 = Math.max(0, Math.floor(H - y - reach))
            const clip = [x0, y0, Math.min(W - x0, reach * 2), Math.min(H - y0, reach * 2)]
            if (clip[2] <= 0 || clip[3] <= 0) continue
            kit.draw(
                b.id,
                act,
                b.life,
                time / 1000,
                x,
                y,
                r,
                b.rgb ?? RED,
                clip,
                babyPen,
                markIt,
                H,
                dpr,
                orbit,
                inks?.behind ?? BEHIND,
            )
        }
        babyPen.globalAlpha = 1
    }

    // Her colour taken `k` of the way to another, in OKLab, read back once as a plain colour.
    function melted(other, k) {
        const probe = document.createElement('i')
        document.body.append(probe)
        probe.style.color = `color-mix(in oklab, ${inks.body}, ${other} ${Math.round(k * 100)}%)`
        const c = getComputedStyle(probe).color
        probe.remove()
        return c
    }

    let fxDrawn = false
    function paintFx(time) {
        const live =
            babies.length || babiesDrawn || specks.length || confetti.length || bubble.on > 0.01
        if (!live) {
            if (fxDrawn) {
                fx.setTransform(1, 0, 0, 1, 0, 0)
                fx.clearRect(0, 0, fxCanvas.width, fxCanvas.height)
                fxDrawn = false
            }
            return
        }
        if (!inks) resolveInks()
        fxDrawn = true
        fx.setTransform(1, 0, 0, 1, 0, 0)
        fx.clearRect(0, 0, fxCanvas.width, fxCanvas.height)
        const [k, ox, oy] = fxCanvas.view
        fx.setTransform(k, 0, 0, k, ox, oy)
        const t = time / 1000
        paintBabies(time)
        for (const p of specks)
            disc(p.x, p.y, p.r * (0.6 + 0.4 * p.life), p.fill, Math.max(0, p.life))
        for (const p of confetti) {
            if (!p.landed) {
                disc(p.x, p.y, p.r, p.fill)
                continue
            }
            // splatted flat, then draining away
            const u = Math.min(1, Math.max(0, p.landed - rests) / DRAIN),
                w = p.r * (1 + 0.9 * Math.min(1, p.landed * 6)) * (1 - u * 0.6),
                h = p.r * 0.35 * (1 - u)
            fx.globalAlpha = 1 - u
            fx.fillStyle = p.fill
            fx.beginPath()
            fx.ellipse(p.x, p.y, w, Math.max(0.05, h), 0, 0, Math.PI * 2)
            fx.fill()
        }
        // the sleep bubble: a soap film, breathing
        if (bubble.on > 0.01) {
            const br = (3 + 3.2 * (0.5 + 0.5 * Math.sin(t * 1.1))) * bubble.on
            bubble.r = br
            const g = fx.createLinearGradient(
                bubble.at.x - br,
                bubble.at.y - br,
                bubble.at.x + br,
                bubble.at.y + br,
            )
            ;['#9ff3ff', '#c9a8ff', '#ffb3e1', '#fff1a8', '#a8ffd8'].forEach((c, q) =>
                g.addColorStop(q / 4, c),
            )
            fx.globalAlpha = 0.22 * bubble.on
            fx.fillStyle = '#ffffff'
            fx.beginPath()
            fx.arc(bubble.at.x, bubble.at.y, br, 0, Math.PI * 2)
            fx.fill()
            fx.globalAlpha = 0.85 * bubble.on
            fx.strokeStyle = g
            fx.lineWidth = 0.45
            fx.beginPath()
            fx.arc(bubble.at.x, bubble.at.y, br, 0, Math.PI * 2)
            fx.stroke()
            fx.globalAlpha = 0.7 * bubble.on
            fx.strokeStyle = '#fff'
            fx.lineWidth = 0.5
            fx.beginPath()
            fx.arc(bubble.at.x, bubble.at.y, br * 0.7, Math.PI * 1.1, Math.PI * 1.45)
            fx.stroke()
        }
        fx.globalAlpha = 1
    }

    // The sleep bubble pops when you touch it.
    const nearBubble = p =>
        bubble.on > 0.5 && Math.hypot(p.x - bubble.at.x, p.y - bubble.at.y) < (bubble.r || 4) + 4
    addEventListener(
        'pointerdown',
        e => {
            if (!core || !nearBubble(toView(e.clientX, e.clientY))) return
            e.stopImmediatePropagation()
            pop(bubble.at.x, bubble.at.y, bubble.r || 4, '#cfe9ff')
            play('snap', 0.6)
            bubble.on = 0
            shows.zs = -1
            feel('wide', 800, 'calm')
            float('surprised', 0.6)
        },
        { capture: true },
    )

    // Type g-o-o-p: she celebrates, and goo confetti flies.
    let typed = ''
    addEventListener('keydown', e => {
        if (e.key.length !== 1) return
        typed = (typed + e.key.toLowerCase()).slice(-4)
        if (typed === 'goop') {
            typed = ''
            celebrate()
        }
    })

    // Night owl: from midnight to five, the studio's in evening light and she nods off sooner.
    const night = () => {
        const h = new Date().getHours()
        return h < 5
    }
    function nightFall() {
        document.documentElement.classList.toggle('night', night())
        PLAY.idle.drowsy = night() ? 14000 : 30000
        PLAY.idle.asleep = night() ? 24000 : 50000
    }

    // ---- the goo
    const warp = cat.querySelector('#goo feDisplacementMap')
    const blob = cat.querySelector('#pullBlob')
    const blobStops = [...cat.querySelectorAll('#pullGrad stop')]
    const gooLayer = cat.querySelector('#gooLayer')
    const pullmap = cat.querySelector('#pullmap')
    const SCALE = tune.stretch * 2.3
    // Where the goo layer's own space starts, in her units (it's moved by this so its map lines up).
    const gooShift = gooLayer.transform.baseVal.consolidate()?.matrix
    const GOO_X = -(gooShift?.e ?? -60),
        GOO_Y = -(gooShift?.f ?? -70)
    const handful = () => ({
        held: false,
        at: { x: 0, y: 0 },
        start: { x: 0, y: 0 },
        down: { x: 0, y: 0 },
        want: { x: 0, y: 0 },
        pos: { x: 0, y: 0 },
        vel: { x: 0, y: 0 },
        peel: 0,
        most: 0,
    })
    // Each hand on her has its own handful of goo, pulled the same way. A new grab always takes a
    // handful that's already relaxed, so goo still flowing back from the last one keeps flowing
    // from where it was: grabbing a squished part adds to the mess, it never resets her.
    const handfuls = ['', '2', '3', '4']
        .map(n =>
            Object.assign(handful(), {
                blob: cat.querySelector(`#pullBlob${n}`),
                stops: [...cat.querySelectorAll(`#pullGrad${n} stop`)],
            }),
        )
        .filter(h => h.blob)
    let goo = handfuls[0]
    let goo2 = handfuls[1] || handful()
    const freeHandful = busy =>
        handfuls
            .filter(h => !h.held && h !== busy)
            .sort((a, b) => Math.hypot(a.pos.x, a.pos.y) - Math.hypot(b.pos.x, b.pos.y))[0] ||
        handfuls[0]

    function stepGoo(s) {
        let settled = true
        const now = performance.now()
        for (const g of handfuls) {
            // Any hand that holds her at her limit long enough, still or not, pinches the tip off as a
            // baby, and has nothing left to pull until it lets go.
            if (g.held && g.limitSince != null && now - g.limitSince > PINCH_HOLD) {
                g.limitSince = null
                pinch(g)
                g.snapped = true
            }
            const opts = g.held ? tune.held : tune.home
            for (const a of ['x', 'y']) {
                const [p, v] = core.spring(
                    g.pos[a],
                    g.vel[a],
                    g.want[a],
                    opts.stiffness,
                    opts.damping,
                    s,
                )
                g.pos[a] = p
                g.vel[a] = v
                if (Math.abs(p - g.want[a]) > 0.01 || Math.abs(v) > 0.05) settled = false
            }
            if (g.held) settled = false
        }
        return settled
    }

    // The flat goop is one colour, so pulling her is reshaping her outline. A hand carries a handful
    // of her: the edge within `HANDFUL` of where it took hold goes with it whole, swelling a little
    // the further it's drawn, and the goo between that and the rest of her necks out after it, most
    // on the side facing the pull. So a pull ends in a drop of her, never a point.
    // No filter, so it costs a path a frame and stays sharp at any size.
    // Her outline at rest, as a path, and as she's drawn now while she's pulled.
    let outline = null,
        restOutline = null,
        shapeNow = null
    // How much she gives to a hand still over her (a share of a stretch).
    const OVER_HER = 0.15
    // Passes smoothing how her edge moves under a pull.
    const EDGE_SMOOTHING = 3
    // How much of her edge a hand carries whole (her units).
    const HANDFUL = 6
    const smooth = (a, b, v) => {
        const t = Math.min(1, Math.max(0, (v - a) / (b - a)))
        return t * t * (3 - 2 * t)
    }
    function sampleOutline() {
        restOutline = bodyEl.getAttribute('d')
        const n = 160,
            len = bodyEl.getTotalLength()
        outline = Array.from({ length: n }, (_, i) => {
            const q = bodyEl.getPointAtLength((len * i) / n)
            return [q.x, q.y]
        })
    }
    function reshape(live) {
        if (!outline) sampleOutline()
        const pulls = handfuls.filter(live).map(g => {
            const len = Math.hypot(g.pos.x, g.pos.y)
            return {
                ax: g.at.x,
                ay: g.at.y,
                px: g.pos.x,
                py: g.pos.y,
                len,
                R: 15 + len * 1.4,
                swell: Math.min(0.4, len / 45),
            }
        })
        if (!pulls.length) {
            shapeNow = null
            if (bodyEl.getAttribute('d') !== restOutline) bodyEl.setAttribute('d', restOutline)
            return
        }
        const moved = outline.map(([x, y]) => {
            let dx = 0,
                dy = 0
            for (const q of pulls) {
                const rx = x - q.ax,
                    ry = y - q.ay,
                    d = Math.hypot(rx, ry)
                if (d >= q.R) continue
                if (d <= HANDFUL) {
                    // In the hand: carried, and drawn round into a drop about where the hand holds her
                    // (round the front, toward the pull), the more so the further it's drawn.
                    const ux = q.len ? q.px / q.len : 0,
                        uy = q.len ? q.py / q.len : 0
                    const ox = rx + ux * HANDFUL * 0.9,
                        oy = ry + uy * HANDFUL * 0.9
                    const ol = Math.hypot(ox, oy) || 1,
                        rb = HANDFUL * (0.7 + q.swell)
                    // Only a pull out of her draws round; a push in just dents.
                    const nx = q.ax - 50,
                        ny = q.ay - 56,
                        nl = Math.hypot(nx, ny) || 1,
                        out = (ux * nx + uy * ny) / nl
                    const round =
                        Math.min(1, q.len / 6) *
                        (1 - smooth(0.6 * HANDFUL, HANDFUL, d)) *
                        smooth(-0.1, 0.4, out)
                    // Drawn down, toward you along the floor, the drop spills wide and low.
                    const spill = Math.max(0, uy) * smooth(0.3, 0.9, uy)
                    const cx = q.ax + q.px + (ox / ol) * rb * (1 + spill * 0.8) - x,
                        cy = q.ay + q.py + (oy / ol) * rb * (1 - spill * 0.45) - y
                    dx += q.px + (cx - q.px) * round
                    dy += q.py + (cy - q.py) * round
                    continue
                }
                const f = (1 - ((d - HANDFUL) / (q.R - HANDFUL)) ** 2) ** 2
                const facing =
                    q.len > 0.01 ? smooth(-0.4, 1, (rx * q.px + ry * q.py) / (d * q.len)) : 0.5
                const w = f * (0.35 + 0.65 * facing)
                dx += q.px * w
                dy += q.py * w
            }
            return [dx, dy]
        })
        // How far each point moves is smoothed along her edge (her shape itself never is), so no pull,
        // or two pulls meeting, can crease or break her outline.
        let disp = moved
        for (let pass = 0; pass < EDGE_SMOOTHING; pass++) {
            const n = disp.length
            disp = disp.map((p, i) => {
                const a = disp[(i - 1 + n) % n],
                    b = disp[(i + 1) % n]
                return [(a[0] + 2 * p[0] + b[0]) / 4, (a[1] + 2 * p[1] + b[1]) / 4]
            })
        }
        const pts = outline.map(([x, y], i) => [x + disp[i][0], y + disp[i][1]])
        shapeNow = pts
        const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
        let d = `M${mid(pts[pts.length - 1], pts[0])
            .map(v => v.toFixed(2))
            .join(' ')}`
        for (let i = 0; i < pts.length; i++) {
            const m = mid(pts[i], pts[(i + 1) % pts.length])
            d += `Q${pts[i][0].toFixed(2)} ${pts[i][1].toFixed(2)} ${m[0].toFixed(2)} ${m[1].toFixed(2)}`
        }
        bodyEl.setAttribute('d', d + 'Z')
    }

    function paintGoo() {
        const live = g => g.blob && (g.held || Math.hypot(g.pos.x, g.pos.y) >= 0.02)
        if (bodyEl) {
            reshape(live)
            return
        }
        if (!handfuls.some(live)) {
            gooLayer.removeAttribute('filter')
            pullmap.setAttribute('display', 'none')
            return
        }
        gooLayer.setAttribute('filter', 'url(#goo)')
        pullmap.removeAttribute('display')
        // Where a hand has her, the map points back to where it grabbed; each blob's falloff
        // stretches everything between into a neck.
        const enc = v => Math.round(Math.min(255, Math.max(0, 128 - (v / SCALE) * 255)))
        for (const g of handfuls) {
            if (!live(g)) {
                g.blob.setAttribute('r', '0')
                continue
            }
            const { x, y } = g.pos,
                len = Math.hypot(x, y)
            const colour = `rgb(${enc(x)},${enc(y)},128)`
            for (const st of g.stops) st.setAttribute('stop-color', colour)
            g.blob.setAttribute('cx', (g.at.x + x + GOO_X).toFixed(3))
            g.blob.setAttribute('cy', (g.at.y + y + GOO_Y).toFixed(3))
            g.blob.setAttribute('r', (11 + len * 1.15).toFixed(3))
        }
        warp.setAttribute('scale', SCALE.toFixed(2))
    }
    // A hand pulling its handful: the same give for every hand, less the further it's pulled;
    // `share` is how much of her each hand gets when more than one has hold of her.
    function pull(g, fx, fy, share = 1, soft = 1) {
        if (g.snapped) return
        const hand = toView(fx, fy),
            { per } = hand
        let dx = fx - g.start.x,
            dy = fy - g.start.y
        // She only stretches once the hand is off her: over her, it's a soft dent at most. And into
        // her near her edge is no pull at all, so she never folds through herself.
        if (insideHer(hand.x, hand.y)) soft = Math.min(soft, OVER_HER)
        const ox = g.at.x - 50,
            oy = g.at.y - 56,
            ol = Math.hypot(ox, oy) || 1
        const inward = (dx * ox + dy * oy) / ol,
            edge = smooth(10, 24, ol)
        if (inward < 0) {
            dx -= (ox / ol) * inward * edge
            dy -= (oy / ol) * inward * edge
        }
        const dist = Math.hypot(dx, dy)
        g.peel = core.field_peel(dist, core.motion_snap_distance(false))
        g.most = Math.max(g.most, g.peel)
        if (g.peel < 0.95 || soft < 1) g.limitSince = null
        else if (g.limitSince == null) g.limitSince = performance.now()
        // How much she gives eases from a dent to a stretch (and back) over a moment, never in a jump.
        const now = performance.now(),
            dt = Math.min(0.1, (now - (g.softAt || now)) / 1000)
        g.softAt = now
        g.soft = g.soft == null ? soft : g.soft + (soft - g.soft) * Math.min(1, dt * 7)
        const reach =
            tune.stretch * share * Math.tanh((dist * per) / (tune.stretch * share)) * g.soft
        const k = dist ? reach / (dist * per) : 0
        g.want = { x: dx * per * k, y: dy * per * k }
    }
    function grab(g, fx, fy, id) {
        const p = toView(fx, fy)
        g.held = true
        g.id = id
        g.at = { x: p.x - g.pos.x, y: p.y - g.pos.y }
        g.start = { x: fx - g.pos.x / p.per, y: fy - g.pos.y / p.per }
        g.peel = g.most = 0
        g.soft = null
        g.snapped = false
        g.limitSince = null
    }
    function release(g) {
        g.held = false
        g.want = { x: 0, y: 0 }
        g.peel = 0
    }

    // ---- the loop
    function tick(time) {
        const t0 = performance.now()
        if (window.goopLog) window.goopTicks = (window.goopTicks || 0) + 1
        const ms = then ? Math.min(time - then, 66) : 16.7
        const dt = (ms * 60) / 1000
        then = time
        let settled = step(lamp, dt)
        settled = step(tilt, dt) && settled
        if (core) {
            settled = stepGaze(dt, ms, time) && settled
            settled = stepGoo(ms / 1000) && settled
            settled = stepFace(ms) && settled
            settled = stepSquish(ms) && settled
            settled = stepFx(ms) && settled
            settled = stepSwing(ms / 1000) && settled
            if (lid.plan) settled = false
        }
        const P = window.goopProf,
            T = performance.now.bind(performance)
        let tA = T()
        paintLight()
        if (P) {
            P.light = (P.light || 0) + T() - tA
            tA = T()
        }
        if (core) {
            paintGoo()
            if (P) {
                P.goo = (P.goo || 0) + T() - tA
                tA = T()
            }
            paintFace(time)
            if (P) {
                P.face = (P.face || 0) + T() - tA
                tA = T()
            }
            paintFx(time)
            if (P) {
                P.fx = (P.fx || 0) + T() - tA
                tA = T()
            }
            settled = paintMarks(time / 1000) && settled
            if (P) {
                P.marks = (P.marks || 0) + T() - tA
                P.n = (P.n || 0) + 1
            }
        }
        frame = settled ? 0 : requestAnimationFrame(tick)
        if (settled) then = 0
        if (window.goopCost) window.goopCost.push(performance.now() - t0)
    }

    // ---- play: every feeling has a gesture, and the gesture always works
    // Pet her (stroke back and forth across her) and she falls in love. Tickle her (quick little
    // wiggles) and she giggles. Whoosh through her and she startles. Tap her: a squint, and three
    // quick taps get her excited. Stretch her far and let go and she's proud. Grab and shake and
    // she's dizzy. Press and hold still and it's a hug. Leave her be and she sleeps. Every press
    // answers at once with both eyes; nothing is gated, counted or random, so what worked once
    // works again. Only a short rest between the same feeling keeps her from being spammed.
    const PLAY = {
        rest: 1500, // ms before the same feeling can come again
        pet: { strokes: 3, within: 2600, travel: 40, speed: [0.12, 1.6] }, // reversals, ms, px, px/ms
        tickle: { wiggles: 6, within: 900, travel: 4, most: 38 }, // reversals, ms, px, px span
        whoosh: { speed: 2.0, through: 320 }, // px/ms, ms from entering her to leaving
        taps: { gap: 700, excited: 3 },
        proud: 0.6, // how far she peels before letting go
        pull: { firm: 0.45, hard: 0.75, yank: 1.2 }, // peel past which a pull is firm, hard; px/ms that's a yank
        shake: { reversals: 4, within: 1000, speed: 1.3 }, // reversals, ms, px/ms
        hug: 900, // ms held still
        press: { open: 0.72, dent: 1.6 },
        idle: { drowsy: 30000, asleep: 50000 },
    }
    // A finger rubs shorter and wiggles smaller than a mouse sweeps, so touch reads its own sizes.
    const FEEL = {
        // slop: how far a tap or a hold may drift (Hammer.js taps 9px; UIKit holds 10pt); hold: ms
        // still before it's a hug (UIKit's long press is half a second). A finger pets quicker than a
        // mouse sweeps, so its shake is a hard back and forth; drag: ms a press may keep one way over
        // her before it reads as a stretch rather than the first stroke of a pet.
        mouse: {
            rubs: 3,
            rubLeg: 30,
            wiggles: 6,
            wiggleLeg: 30,
            wiggleWithin: 900,
            shake: 1.3,
            shakes: 4,
            petLeg: 40,
            tickleMost: 38,
            slop: 6,
            hold: 900,
            drag: 300,
        },
        touch: {
            rubs: 2,
            rubLeg: 18,
            wiggles: 4,
            wiggleLeg: 22,
            wiggleWithin: 900,
            shake: 2.2,
            shakes: 4,
            petLeg: 22,
            tickleMost: 26,
            slop: 10,
            hold: 500,
            drag: 450,
        },
    }
    // How a pull feels, by where on her it takes hold and how hard (gentle, firm, hard): her face,
    // what comes off her, and which way her body goes (toward the hand or away from it, and how far
    // she bows). Each zone has one look you can read across the room, and harder only makes more of it.
    // Her ears she leans into, smitten, till it's a yank; her bottom is an innocent "oh my!" (an eep
    // as it's taken, then bashful and blushing, turned away with hearts, a shy little shimmy pulled
    // hard, never upset); her sides she squirms away from, never comfortable; elsewhere a stretch.
    // A zone's marks take turns while it's held.
    const ZONES = {
        ears: [
            ['love', 'love', 0.7, 0.15],
            ['happy', 'excited', 0.75, 0.15],
            ['strain', 'sweat', -0.7, 0],
        ],
        bottom: [
            ['shy', ['love'], -0.75, 0.35],
            ['shy', ['love', 'surprised'], -0.75, 0.4],
            ['shy', ['surprised', 'love'], -0.75, 0.45],
        ],
        sides: [
            ['squeeze', null, -0.6, 0],
            ['strain', 'sweat', -0.7, 0],
            ['fluster', 'sweat', -0.75, 0],
        ],
        body: [
            ['squeeze', null, 0, 0],
            ['strain', null, 0, 0],
            ['fluster', 'sweat', 0, 0],
        ],
    }
    // Which zone a point on her is (her units): her ears along her top, her bottom under her eyes,
    // her sides out past her eyes, her middle the rest.
    function zoneOf({ x, y }) {
        if (y < 34 && Math.abs(x - 50) > 10) return 'ears'
        if (y > 68) return 'bottom'
        return Math.abs(x - 50) > 19 ? 'sides' : 'body'
    }
    // How often a held pull's marks come again (ms).
    const MARK_EVERY = 1100
    // A mark off her that shows even with another still floating.
    function mark(name) {
        if (name === 'sweat') {
            shows.sweat = performance.now() / 1000
            setTimeout(() => {
                shows.sweat = -1
                wake()
            }, 1400)
            wake()
        } else emanate(name, 1.4)
    }
    // Where her cheeks are, for two hands taking one each (her units): between these heights, and
    // at least this far apart.
    const CHEEKS = { top: 38, bottom: 76, apart: 22 }
    // How close two taps are to count as a double (ms), as iOS reads one.
    const DOUBLE_TAP = 350
    // Faces only a hand on her makes, and how long one outlasts the hand.
    const HAND_FACES = ['squeeze', 'strain', 'fluster', 'scanning']
    const HANDS_OFF = 1600
    function handsOff() {
        clearTimeout(handsTimer)
        if (document.hidden || fingers.size || press || !HAND_FACES.includes(feeling())) return
        handsTimer = setTimeout(
            () => {
                if (fingers.size || press) return
                feel('calm')
                lid.rest = 1
                wake()
            },
            Math.max(0, face.since + HANDS_OFF - performance.now()),
        )
    }
    for (const event of ['pointerup', 'pointercancel'])
        addEventListener(event, () => queueMicrotask(handsOff))
    const feelFor = e => (e.pointerType === 'mouse' ? FEEL.mouse : FEEL.touch)
    const lastFelt = {}
    const fresh = name => performance.now() - (lastFelt[name] || -1e9) > PLAY.rest
    const felt = name => {
        lastFelt[name] = performance.now()
    }
    // Something floating off her: one kind at a time, so each reads.
    function float(name, seconds) {
        const busy =
            (shows.feeling >= 0 && performance.now() / 1000 < shows.until) || shows.sweat >= 0
        if (busy) return false
        if (name === 'sweat') {
            shows.sweat = performance.now() / 1000
            setTimeout(() => (shows.sweat = -1), seconds * 1000)
            wake()
            return true
        }
        emanate(name, seconds)
        return true
    }

    // ---- the swing and the ring (the keychain only)
    const swing = { a: 0, v: 0, on: false }
    const ring = cat.querySelector('#ring')
    const jingle = { a: 0, v: 0 }
    function kick(by) {
        if (!ring) return
        swing.v += by
        swing.on = true
        wake()
    }
    function stepSwing(s) {
        let done = true
        if (swing.on) {
            ;[swing.a, swing.v] = core.spring(swing.a, swing.v, 0, 26, 0.22, s)
            if (Math.abs(swing.a) < 0.05 && Math.abs(swing.v) < 0.05) {
                swing.a = swing.v = 0
                swing.on = false
            } else done = false
            cat.style.transform = swing.a ? `rotate(${swing.a.toFixed(2)}deg)` : ''
        }
        if (ring && (jingle.a || jingle.v)) {
            ;[jingle.a, jingle.v] = core.spring(jingle.a, jingle.v, 0, 60, 0.2, s)
            if (Math.abs(jingle.a) < 0.05 && Math.abs(jingle.v) < 0.05) jingle.a = jingle.v = 0
            else done = false
            ring.setAttribute('transform', jingle.a ? `rotate(${jingle.a.toFixed(2)} 50 21.6)` : '')
        }
        return done
    }

    // ---- the phone's tilt turns her: the core's 2.5D turn, on a weighty spring
    // Gravity across the screen comes from the accelerometer (tilt angles lock up held upright),
    // or from the tilt where there's no accelerometer. iOS asks first, so the first finished tap asks.
    const gyro = { on: false, base: null, g: 0, b: 0, g0: null }
    let touching = false
    function onTilt(gamma, beta) {
        if (gamma == null || beta == null) return
        if (gyro.base == null) gyro.base = beta
        const r = Math.PI / 180
        // Gravity on the screen (x right, y down), as much of it as lies in the screen's plane.
        const gx = Math.cos(beta * r) * Math.sin(gamma * r),
            gy = Math.sin(beta * r)
        gyro.fromTilt = { x: gx, y: gy }
        // The accelerometer, when it's on, knows gravity better (tilt angles lock up held upright).
        if (!gyro.motion) sagToward(gx, gy)
        const b = Math.max(-30, Math.min(30, beta - gyro.base))
        const dx = gyro.dx || 0
        if (!hand.on && !goo.held && !watching)
            gaze.goal = { x: Math.max(-1, Math.min(1, dx * 1.2)), y: 0.2 }
        if (!touching && !(hover.matches && last.mouse)) {
            const box0 = box()
            lamp.goal = {
                x: box0.left + box0.width / 2 - dx * box0.width * 1.1,
                y: box0.top - box0.height * 0.3 - (b / 30) * box0.height * 0.6,
            }
            lamp.opts = tune.follow
        }
        if (Math.abs(gamma - gyro.g) + Math.abs(beta - gyro.b) > 0.15) stir()
        gyro.g = gamma
        gyro.b = beta
        wake()
    }
    // Real gravity turns her in the core's 2.5D: tip the phone sideways and her face rides round
    // her front; tip it toward or away from you and she bows. Relative to how you first held it.
    // Neutral is however you're holding the phone, not flat: it starts at a comfortable hold (about
    // 40° up from flat; people choose 34–36° for tablets) and slowly follows your grip, quicker for
    // toward/away than for side to side, the way parallax effects re-centre. So a tilt turns her,
    // and a new way of holding the phone soon reads as straight on again. Small wobbles of the
    // hand are ignored, and lying flat there's no up on the screen, so she stays put.
    function sagToward(gx, gy) {
        const now = performance.now()
        const dt = Math.min(0.25, (now - (gyro.seen || now)) / 1000)
        gyro.seen = now
        if (!gyro.neutral) gyro.neutral = { x: 0, y: Math.sin((40 * Math.PI) / 180) }
        gyro.neutral.x += (gx - gyro.neutral.x) * (1 - Math.exp(-dt / 5))
        gyro.neutral.y += (gy - gyro.neutral.y) * (1 - Math.exp(-dt / 2.5))
        const dead = (v, d) => Math.sign(v) * Math.max(0, Math.abs(v) - d)
        const upright = Math.min(1, Math.hypot(gx, gy) / 0.35)
        const dx = dead(gx - gyro.neutral.x, 0.04) * upright,
            dy = dead(gy - gyro.neutral.y, 0.04) * upright
        gyro.dx = dx
        if (!watching && !press?.zone)
            tilt.goal = {
                yaw: Math.max(-0.75, Math.min(0.75, dx * 1.3)),
                pitch: Math.max(-0.4, Math.min(0.4, dy * 1.2)),
                lean: 0,
            }
        wake()
    }
    // Real gravity from the accelerometer, turned onto the screen.
    // A shake is hard jolts back and forth, close together: the hand's acceleration (the full
    // reading with gravity filtered out, which every phone reports alike) peaking past `hard`,
    // each peak the other way from the last, `jolts` of them within `within`. A soft wiggle never
    // gets there; a rest after each, so a long shake is one burst at a time.
    const SHAKE = { hard: 12, jolts: 4, within: 1100, rest: 2200 }
    const shake = { down: null, peaks: [], top: null, at: -1e9 }
    function onShake(e) {
        const g = e.accelerationIncludingGravity
        if (!g || g.x == null) return
        const now = performance.now()
        shake.down = shake.down
            ? shake.down.map((v, i) => v * 0.9 + [g.x, g.y, g.z][i] * 0.1)
            : [g.x, g.y, g.z]
        const hand = [g.x - shake.down[0], g.y - shake.down[1], g.z - shake.down[2]],
            push = Math.hypot(...hand)
        if (shake.readout) shake.readout(push)
        // A peak is the hardest moment of a push past `hard`; it's counted once the push eases.
        if (push > SHAKE.hard) {
            if (!shake.top || push > shake.top.push) shake.top = { push, hand, now }
            return
        }
        if (!shake.top) return
        const peak = shake.top,
            before = shake.peaks.at(-1)
        shake.top = null
        const back = !before || before.hand.reduce((sum, v, i) => sum + v * peak.hand[i], 0) < 0
        if (!back) return
        shake.peaks = shake.peaks.filter(p => now - p.now < SHAKE.within).concat(peak)
        if (shake.peaks.length >= SHAKE.jolts && now - shake.at > SHAKE.rest) {
            shake.at = now
            shake.peaks = []
            shaken()
        }
    }
    // dev:start
    // ?shake shows how hard each push reads, for tuning on a phone.
    if (new URLSearchParams(location.search).has('shake')) {
        const tag = Object.assign(document.createElement('div'), {
            style: 'position:fixed;left:.75rem;bottom:.75rem;font:12px ui-monospace,monospace;color:var(--muted);z-index:9',
        })
        document.body.append(tag)
        let most = 0,
            since = 0
        shake.readout = push => {
            const now = performance.now()
            if (now - since > 1000) {
                most = 0
                since = now
            }
            most = Math.max(most, push)
            tag.textContent = `push ${push.toFixed(1)}  most ${most.toFixed(1)}  jolts ${shake.peaks.length}`
        }
    }
    // dev:end
    function onJolt(e) {
        onShake(e)
        const g = e.accelerationIncludingGravity
        if (g && g.x != null) {
            const sa = ((screen.orientation?.angle ?? window.orientation ?? 0) * Math.PI) / 180
            const x = g.x * Math.cos(sa) + g.y * Math.sin(sa),
                y = -g.x * Math.sin(sa) + g.y * Math.cos(sa)
            // Platforms disagree on the sign: agree with the tilt reading if there is one, else with
            // whoever opened the page holding it the right way up.
            if (!gyro.sign) {
                const t = gyro.fromTilt
                gyro.sign = t ? Math.sign(x * t.x + -y * t.y) || 1 : y < 0 ? 1 : -1
            }
            const gx = (gyro.sign * x) / 9.81,
                gy = (-gyro.sign * y) / 9.81
            if (!gyro.motion) gyro.motion = true
            gyro.lowx = gyro.lowx == null ? gx : gyro.lowx * 0.8 + gx * 0.2
            gyro.lowy = gyro.lowy == null ? gy : gyro.lowy * 0.8 + gy * 0.2
            sagToward(gyro.lowx, gyro.lowy)
        }
    }
    function startGyro() {
        if (!surface || gyro.on || typeof DeviceOrientationEvent === 'undefined') return
        const go = () => {
            if (gyro.on) return
            gyro.on = true
            addEventListener('deviceorientation', e => onTilt(e.gamma, e.beta))
        }
        const jolts = () => addEventListener('devicemotion', onJolt)
        if (
            typeof DeviceMotionEvent !== 'undefined' &&
            typeof DeviceMotionEvent.requestPermission === 'function'
        )
            DeviceMotionEvent.requestPermission()
                .then(s => s === 'granted' && jolts())
                .catch(() => {})
        else if (typeof DeviceMotionEvent !== 'undefined') jolts()
        if (typeof DeviceOrientationEvent.requestPermission === 'function')
            DeviceOrientationEvent.requestPermission()
                .then(s => s === 'granted' && go())
                .catch(() => {})
        else go()
    }
    if (
        typeof DeviceOrientationEvent !== 'undefined' &&
        typeof DeviceOrientationEvent.requestPermission !== 'function'
    )
        startGyro()
    // iOS only asks from a finished tap (touchend or click), and keeps asking until it's answered.
    for (const ev of ['touchend', 'click']) addEventListener(ev, startGyro)
    addEventListener('pointerdown', e => {
        stir()
        if (e.pointerType === 'touch') touching = true
    })
    // Anything you do keeps her awake: a touch anywhere, a key, a scroll, a lift of the finger.
    for (const ev of ['touchstart', 'touchend', 'keydown', 'wheel', 'pointerup'])
        addEventListener(ev, () => stir(), { passive: true })
    // The page is her play surface, so nothing zooms it: Safari double-tap zooms outside her (and
    // with pinching blocked there's no way back out), so the second tap of a double is let go, and
    // so is Safari's own pinch gesture. Her touches are pointer events and never see this.
    if (surface) {
        let lastTap = 0
        addEventListener(
            'touchend',
            e => {
                if (e.timeStamp - lastTap < DOUBLE_TAP && e.cancelable) e.preventDefault()
                lastTap = e.timeStamp
            },
            { passive: false },
        )
        for (const ev of ['gesturestart', 'gesturechange', 'dblclick'])
            addEventListener(ev, e => e.preventDefault(), { passive: false })
    }
    addEventListener('pointerup', e => {
        if (e.pointerType === 'touch') {
            touching = false
            if (!gyro.on) {
                lamp.goal = rest()
                lamp.opts = tune.settle
            }
            wake()
        }
    })

    // ---- idle: sleepy, then asleep. A tap wakes her.
    let idleTimers = []
    let stirred = 0
    function stir() {
        handsOff()
        if (document.hidden) return
        // Cheap to call often: the clock only restarts once a second at most.
        const now = performance.now()
        if (feeling() !== 'sleepy' && lid.rest === 1 && now - stirred < 1000 && idleTimers.length)
            return
        stirred = now
        for (const t of idleTimers) clearTimeout(t)
        if (feeling() === 'sleepy') feel('calm')
        // Drowsy first: her own calm face with lids growing heavy and slow, heavy blinks (the core's
        // sleepy face reads as sad on her). Then properly asleep, with z's.
        if (feeling() !== 'asleep' && !flirt.on) lid.rest = 1
        idleTimers = [
            // Never while anyone's touching her, held still or not; lifting a finger starts the clock again.
            setTimeout(() => {
                if (!goo.held && !fingers.size && feeling() !== 'asleep') {
                    lid.rest = 0.62
                    blinkNow('sleepy')
                    wake()
                }
            }, PLAY.idle.drowsy),
            setTimeout(() => {
                if (!goo.held && !fingers.size) {
                    feel('asleep')
                    shows.zs = performance.now() / 1000
                    wake()
                }
            }, PLAY.idle.asleep),
        ]
    }

    // She looks away from the lamp, never at it.
    function lookAway(px, py) {
        if (watching || held.el) return
        const r = box()
        const dx = px - (r.left + r.width / 2),
            dy = py - (r.top + r.height * 0.6)
        const dist = Math.hypot(dx, dy) || 1
        const away = Math.min(dist / (r.width * 0.9), 1)
        // In her room the cursor is a lamp, so she looks off it; on a page with no lamp she looks at it.
        const k = (room ? -away : away) / dist
        gaze.goal = { x: dx * k, y: dy * k * 0.6 }
    }
    const onHer = (px, py) => {
        const r = box()
        return (
            px > r.left + r.width * 0.08 &&
            px < r.right - r.width * 0.08 &&
            py > r.top + r.height * 0.18 &&
            py < r.bottom - r.height * 0.04
        )
    }

    // Every sample a pointer made since the last event, or just the event (some browsers hand back
    // an empty list rather than none).
    const samples = e => {
        const all = e.getCoalescedEvents?.()
        return all && all.length ? all : [e]
    }

    // A back-and-forth in any direction: a stroke turns when the hand heads back against the way
    // it was going (more than ~120° round), after travelling at least a little.
    function stroke(s, x, y, t) {
        const dx = x - s.px,
            dy = y - s.py,
            d = Math.hypot(dx, dy)
        if (d < 1.5) return false
        s.px = x
        s.py = y
        const ux = dx / d,
            uy = dy / d
        let turned = false
        if (s.dir && ux * s.dir.x + uy * s.dir.y < -0.5 && s.leg >= 4) {
            s.turns.push({ t, leg: s.leg, speed: s.leg / Math.max(1, t - s.legAt) })
            s.leg = 0
            s.legAt = t
            s.dir = null
            turned = true
        }
        s.dir = s.dir
            ? { x: s.dir.x * 0.6 + ux * 0.4, y: s.dir.y * 0.6 + uy * 0.4 }
            : { x: ux, y: uy }
        const n = Math.hypot(s.dir.x, s.dir.y) || 1
        s.dir = { x: s.dir.x / n, y: s.dir.y / n }
        s.leg += d
        return turned
    }

    // ---- reading the hand over her: strokes, wiggles and whooshes
    const hand = {
        x: 0,
        y: 0,
        t: 0,
        dir: null,
        leg: 0,
        legAt: 0,
        px: 0,
        py: 0,
        turns: [],
        on: false,
        enteredAt: 0,
        enterSpeed: 0,
    }
    const last = { mouse: false }

    function sense(e, now) {
        const dx = e.clientX - hand.x,
            dy = e.clientY - hand.y,
            dt = Math.max(1, now - hand.t)
        const speed = Math.hypot(dx, dy) / dt
        const on = onHer(e.clientX, e.clientY)
        if (on && !hand.on) {
            hand.enteredAt = now
            hand.enterSpeed = speed
            hand.turns = []
            hand.leg = 0
            hand.dir = null
            hand.px = e.clientX
            hand.py = e.clientY
            hand.legAt = now
        }
        if (!on && hand.on) {
            // Through her and out the other side in a blink: a whoosh.
            if (
                now - hand.enteredAt < PLAY.whoosh.through &&
                Math.max(speed, hand.enterSpeed) > PLAY.whoosh.speed &&
                fresh('startle') &&
                !goo.held
            ) {
                felt('startle')
                if (feeling() === 'asleep') shows.zs = -1
                feel('wide', 900, 'calm')
                float('surprised', 0.8)
            } else if (['love', 'happy'].includes(feeling())) feel('happy', 1800)
        }
        hand.on = on
        hand.x = e.clientX
        hand.y = e.clientY
        hand.t = now
        if (!on || goo.held) return
        const f = feelFor(e)
        for (const q of samples(e)) stroke(hand, q.clientX, q.clientY, now)
        const recent = within => hand.turns.filter(t => now - t.t < within)
        const wiggles = recent(f.wiggleWithin).filter(t => t.leg < f.tickleMost)
        const strokes = recent(PLAY.pet.within).filter(t => t.leg >= f.petLeg)
        if (wiggles.length >= f.wiggles && fresh('tickle')) {
            felt('tickle')
            hand.turns = []
            feel('happy', 1400)
            float('excited', 0.7)
            blinkNow('twice')
        } else if (
            strokes.length >= (e.pointerType === 'mouse' ? PLAY.pet.strokes : f.rubs) &&
            speed < PLAY.pet.speed[1] &&
            fresh('pet')
        ) {
            felt('pet')
            hand.turns = []
            feel('love', 2600, 'happy')
            float('love', 1.6)
        }
    }

    addEventListener(
        'pointermove',
        e => {
            const now = performance.now()
            stir()
            last.mouse = e.pointerType === 'mouse'
            if (surface && e.pointerType === 'touch' && !still.matches) {
                lamp.goal = { x: e.clientX, y: e.clientY }
                lamp.opts = tune.follow
            }
            if (goo.held) {
                hand.x = e.clientX
                hand.y = e.clientY
                hand.t = now
                return
            }
            if (hover.matches && !still.matches && e.pointerType === 'mouse') {
                lamp.goal = { x: e.clientX, y: e.clientY }
                lamp.opts = tune.follow
                lookAway(e.clientX, e.clientY)
            }
            sense(e, now)
            wake()
        },
        { passive: true },
    )

    // ---- pressing her: an answer at once, then a tap, a hug, a stretch or a shake
    let press = null
    let taps = []
    // Every finger on her, by id. The first drives taps, rubs and stretches; a second makes it a
    // squish: spread the two and her goo stretches between them, pinch them and she squishes.
    const fingers = new Map()
    const squish = { on: false, d0: 0, s: 1, goal: 1, angle: 0 }
    const pair = () => {
        const [a, b] = [...fingers.values()]
        return { d: Math.hypot(b.x - a.x, b.y - a.y), angle: Math.atan2(b.y - a.y, b.x - a.x) }
    }
    function stepSquish(ms) {
        const k = 1 - Math.exp(-ms / (squish.on ? 150 : 320))
        squish.s += (squish.goal - squish.s) * k
        const done = !squish.on && Math.abs(squish.s - 1) < 0.002
        if (done) squish.s = 1
        const stage = cat.parentElement
        if (Math.abs(squish.s - 1) < 0.002) {
            stage.style.transform = ''
            return true
        }
        // Stretched along the line between the fingers, thinner across it, about the same volume.
        const a = (squish.angle * 180) / Math.PI
        stage.style.transform = `rotate(${a.toFixed(2)}deg) scale(${squish.s.toFixed(4)}, ${(1 / Math.sqrt(squish.s)).toFixed(4)}) rotate(${(-a).toFixed(2)}deg)`
        return done
    }
    // iOS's own pinch and zoom must never take her.
    if (surface)
        for (const ev of ['gesturestart', 'gesturechange'])
            document.addEventListener(ev, e => e.preventDefault())
    function dent(p) {
        const dx = 50 - p.x,
            dy = 52 - p.y,
            d = Math.hypot(dx, dy) || 1
        goo.want = {
            x: goo.pos.x + (dx / d) * PLAY.press.dent,
            y: goo.pos.y + (dy / d) * PLAY.press.dent,
        }
    }
    cat.addEventListener('pointerdown', e => {
        if (!core || e.button > 0) return
        e.preventDefault()
        try {
            cat.setPointerCapture(e.pointerId)
        } catch {}
        fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
        if (fingers.size >= 2 && press && !press.ring) {
            // A second hand: it takes its own handful, and the two share her from here on.
            clearTimeout(press.hug)
            press.multi = true
            goo2 = freeHandful(goo)
            grab(goo2, e.clientX, e.clientY, e.pointerId)
            const q = pair()
            play('splat', 0.4)
            squish.on = true
            squish.d0 = Math.max(20, q.d)
            squish.angle = q.angle
            squish.goal = squish.s
            squish.base = squish.s
            // Both cheeks, one hand each (either side of her middle, at her cheeks, well apart): a kid
            // pulling her cheeks, and she loves it.
            const [l, r] = [goo.at, goo2.at].sort((m, n) => m.x - n.x)
            squish.cheeks =
                l.x < 50 &&
                r.x > 50 &&
                r.x - l.x > CHEEKS.apart &&
                [l, r].every(c => c.y > CHEEKS.top && c.y < CHEEKS.bottom)
            squish.treat = 0
            if (squish.cheeks) feel('happy')
            else if (!['strain', 'fluster'].includes(feeling())) feel('squeeze')
            wake()
            return
        }
        if (fingers.size > 1) return
        stir()
        const now = performance.now()
        const p = toView(e.clientX, e.clientY)
        if (ring && p.y < 22.5) {
            press = { ring: true }
            jingle.v += rand(-260, 260)
            wake()
            return
        }
        press = {
            id: e.pointerId,
            x: e.clientX,
            y: e.clientY,
            t: now,
            moved: 0,
            trail: [[e.clientX, e.clientY, now]],
            turns: [],
            dir: null,
            leg: 0,
            legAt: now,
            px: e.clientX,
            py: e.clientY,
            shook: false,
            hugged: false,
            rubbing: false,
        }
        // Both lids soften and she gives under the finger, right away.
        lid.rest = PLAY.press.open
        goo = freeHandful(goo2.held ? goo2 : null)
        grab(goo, e.clientX, e.clientY, e.pointerId)
        dent(p)
        cat.classList.add('held')
        press.feel = feelFor(e)
        press.hug = setTimeout(() => {
            if (!press || press.moved > press.feel.slop) return
            press.hugged = true
            felt('hug')
            lid.rest = 1
            feel('love', 2200, 'happy')
            blinkNow('slow')
            float('love', 1)
        }, feelFor(e).hold)
        wake()
    })
    cat.addEventListener('pointermove', e => {
        if (fingers.has(e.pointerId)) fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
        if (squish.on && fingers.size >= 2) {
            // Both hands pull their own handfuls on the same curve, each getting a share of her, and her
            // whole body gives a little along the line between them: spread and she stretches, pinch
            // and she squishes, both easing off the further they go.
            const a = fingers.get(press.id),
                b = fingers.get(goo2.id)
            if (a) pull(goo, a.x, a.y, 0.72)
            if (b) pull(goo2, b.x, b.y, 0.72)
            const q = pair()
            const raw = q.d / squish.d0
            // Starting from however squished she already is; that relaxes back slowly, as goo does.
            squish.base = 1 + ((squish.base ?? 1) - 1) * 0.985
            squish.goal = Math.max(
                0.78,
                Math.min(1.25, squish.base + 0.13 * Math.tanh((raw - 1) / 0.45)),
            )
            squish.angle = q.angle
            const t = Math.max(goo.peel, goo2.peel) + Math.abs(raw - 1) * 0.35
            if (squish.cheeks) {
                // Pulled apart: squinty-happy and blushing, hearts and sparkles taking turns; squished
                // together: shy. Never a strain.
                const now = performance.now()
                if (raw < 0.95) {
                    if (feeling() !== 'shy') feel('shy')
                } else if (raw > 1.04 && feeling() !== 'love') feel('love')
                if (raw > 1.04 && now - squish.treat > MARK_EVERY) {
                    squish.treat = now
                    mark((squish.marks = (squish.marks || 0) + 1) % 2 ? 'love' : 'excited')
                }
                wake()
                return
            }
            if (t > 0.5 && !['strain', 'fluster'].includes(feeling())) {
                feel('strain')
                float('sweat', 1.2)
            } else if (t > 0.75 && feeling() === 'strain') feel('fluster')
            else if (t < 0.35 && ['strain', 'fluster'].includes(feeling())) feel('squeeze')
            wake()
            return
        }
        if (!press || press.ring || e.pointerId !== press.id) return
        const now = performance.now()
        // Every sample the finger made since the last frame (Safari 18.2+ coalesces them).
        for (const q of samples(e)) stroke(press, q.clientX, q.clientY, performance.now())
        press.moved = Math.max(press.moved, Math.hypot(e.clientX - press.x, e.clientY - press.y))
        if (window.goopLog) window.goopPress = press
        press.trail.push([e.clientX, e.clientY, now])
        while (press.trail.length > 2 && now - press.trail[0][2] > 60) press.trail.shift()
        if (press.moved < press.feel.slop) return
        // Back and forth under a held finger: long easy strokes are a rub (love), tiny quick ones a
        // tickle, long hard ones a shake (dizzy). Anything else is a stretch.
        const f = feelFor(e)
        const turns = within => press.turns.filter(t => now - t.t < within)
        const rubs = turns(PLAY.pet.within).filter(t => t.leg >= f.rubLeg && t.speed < f.shake)
        const wiggles = turns(f.wiggleWithin).filter(t => t.leg < f.wiggleLeg)
        const shakes = turns(PLAY.shake.within).filter(t => t.leg >= f.rubLeg && t.speed >= f.shake)
        // Back and forth before it's gone far is a rub or a tickle, not a grab.
        if (press.turns.length && press.moved < 60) press.rubbing = true
        // Once a press is recognised it stays that gesture until the finger lifts, and its feeling
        // holds steady while you keep at it: no flicking between faces mid-rub.
        if (!press.kind) {
            if (shakes.length >= f.shakes) press.kind = 'shake'
            else if (wiggles.length >= f.wiggles) press.kind = 'tickle'
            else if (rubs.length >= f.rubs) press.kind = 'rub'
            else if (
                !press.rubbing &&
                press.moved > 40 &&
                (!onHer(e.clientX, e.clientY) || now - press.legAt > f.drag)
            )
                press.kind = 'stretch'
            if (press.kind) clearTimeout(press.hug)
            if (press.kind === 'stretch')
                play('pull', Math.min(1, press.moved / Math.max(1, now - press.t)))
            if (press.kind === 'shake') {
                press.shook = true
                felt('shake')
                feel('scanning', 1400, 'fluster')
                float('sweat', 1.2)
            }
            if (press.kind === 'tickle') {
                felt('tickle')
                feel('happy')
                float('excited', 0.7)
                blinkNow('twice')
                press.treat = now
            }
            if (press.kind === 'rub') {
                felt('pet')
                feel('love')
                float('love', 1.6)
                press.treat = now
            }
            if (press.kind === 'rub' || press.kind === 'tickle') press.rubbing = true
        } else if (press.kind === 'rub' && now - press.treat > 2600) {
            // Still being petted: another heart now and then, the same face.
            press.treat = now
            float('love', 1.4)
        } else if (press.kind === 'tickle' && wiggles.length >= 2 && now - press.treat > 1200) {
            press.treat = now
            float('excited', 0.6)
        }
        // Until it's read as a stretch she only gives a little under the hand; a stretch necks her after it.
        const stretching = press.kind === 'stretch'
        pull(goo, e.clientX, e.clientY, 1, stretching ? 1 : 0.3)
        const meant = e.pointerType === 'mouse' ? 0.15 : 0.25
        // How a pull feels is where it took her and how hard: her zone, settled as the pull starts to
        // tell, and its strength, which only ever climbs while the hand's on her (a yank starts a step up).
        if (stretching && !press.multi && goo.peel > meant) {
            press.zone ??= zoneOf(goo.at)
            press.yank ??= press.moved / Math.max(1, now - press.t) > PLAY.pull.yank ? 1 : 0
            const level = Math.min(
                2,
                (goo.peel > PLAY.pull.hard ? 2 : goo.peel > PLAY.pull.firm ? 1 : 0) + press.yank,
            )
            if (level > (press.level ?? -1)) {
                const first = press.level == null
                press.level = level
                const [face, off] = ZONES[press.zone][level]
                // Her bottom, taken: an eep first.
                if (first && press.zone === 'bottom') {
                    feel('wide', 350, face)
                    mark('surprised')
                } else feel(face)
                if (off && !(first && press.zone === 'bottom')) mark([].concat(off)[0])
                press.treat = now
                press.marks = 0
            }
            const [face, offs, toward, bow] = ZONES[press.zone][press.level]
            const turns = offs ? [].concat(offs) : []
            // Her body: toward the hand's side or away from it, bowed; squirming where it's no fun.
            const side = Math.sign(toView(e.clientX, e.clientY).x - 50) || 1
            // Squirming where it's no fun; on her bottom pulled hard, a shy little shimmy.
            const squirm =
                toward < 0 && HAND_FACES.includes(face)
                    ? Math.sin(now / 95) * 0.15
                    : press.zone === 'bottom' && press.level === 2
                      ? Math.sin(now / 140) * 0.12
                      : 0
            tilt.goal = { yaw: side * toward + squirm, pitch: bow, lean: 0 }
            // Her eyes go with her: to the hand she's leaning into, away from one she's turning from.
            if (toward)
                gaze.goal = { x: Math.sign(toward) * side * 0.95, y: bow > 0.2 ? 0.6 : -0.1 }
            // And what comes off her keeps coming while it's held.
            if (turns.length && now - press.treat > MARK_EVERY) {
                press.treat = now
                press.marks++
                mark(turns[press.marks % turns.length])
            }
            // Where it's no fun, at its hardest: her eyes tremble, and held at her limit she panics.
            if (face === 'strain' || face === 'fluster') {
                if (goo.peel > 0.72 && now - (press.trembleAt || 0) > 140) {
                    press.trembleAt = now
                    gaze.goal = { x: (Math.random() - 0.5) * 0.35, y: (Math.random() - 0.5) * 0.2 }
                }
                if (goo.peel > 0.95 && now - (press.panicAt || 0) > 1500) {
                    press.panicAt = now
                    feel('wide', 450, face)
                    float('surprised', 0.6)
                    setTimeout(() => blinkNow('bat'), 420)
                }
            }
        }
        wake()
    })

    const letGo = e => {
        fingers.delete(e.pointerId)
        for (const h of handfuls)
            if (h.held && (h.id === e.pointerId || !fingers.size)) {
                if (h !== goo || press?.multi || !fingers.size) release(h)
            }
        wake()
        if (squish.on && fingers.size < 2) {
            squish.on = false
            squish.goal = 1
            squish.after = true
            wake()
        }
        if (squish.after) {
            // A squish is over once every finger's off her, in whatever order they lift.
            if (fingers.size) return
            squish.after = false
            if (press) {
                clearTimeout(press.hug)
                press = null
            }
            release(goo)
            release(goo2)
            lid.rest = 1
            cat.classList.remove('held')
            if (watching) feel('calm')
            else if (squish.cheeks) {
                feel('happy', 1200)
                blinkNow('twice')
            } else feel('fluster', 900, 'happy')
            squish.cheeks = false
            setTimeout(() => blinkNow('twice'), 700)
            wake()
            return
        }
        if (!press || (press.id !== undefined && e.pointerId !== press.id)) return
        if (press.multi) {
            if (fingers.size) return
            clearTimeout(press.hug)
            press = null
            release(goo)
            release(goo2)
            lid.rest = 1
            cat.classList.remove('held')
            wake()
            return
        }
        const p = press
        press = null
        clearTimeout(p.hug)
        if (p.ring) return
        const now = performance.now()
        goo.held = false
        goo.want = { x: 0, y: 0 }
        lid.rest = feeling() === 'sleepy' ? 0.7 : 1
        cat.classList.remove('held')
        if (e.clientX !== undefined) lookAway(e.clientX, e.clientY)
        if (p.hugged) return
        if (p.moved < p.feel.slop) {
            // A tap. Asleep, it wakes her; awake, a squint, and three quick ones get her excited.
            // Woken by a tap: groggy for a moment (heavy lids, a slow blink), then herself again.
            if (feeling() === 'asleep') {
                shows.zs = -1
                feel('calm')
                lid.rest = 0.62
                blinkNow('sleepy')
                setTimeout(() => {
                    lid.rest = 1
                    wake()
                }, 1100)
                return
            }
            taps = taps.filter(t => now - t < PLAY.taps.gap * PLAY.taps.excited).concat(now)
            felt('tap')
            play('poke')
            if (taps.length >= PLAY.taps.excited) {
                taps = []
                feel('excited', 1100, 'happy')
                float('excited', 0.8)
            } else {
                feel('happy', 900)
                blinkNow('blink')
            }
            wake()
            return
        }
        if (p.kind === 'rub') {
            feel('happy', 1800)
            return
        }
        if (p.kind === 'tickle') {
            feel('happy', 1200)
            return
        }
        if (p.shook || p.rubbing) return
        const first = p.trail[0],
            end = p.trail[p.trail.length - 1]
        const fast =
            Math.hypot(end[0] - first[0], end[1] - first[1]) / Math.max(1, end[2] - first[2])
        if (ring && fast > 1) kick(Math.sign(end[0] - first[0] || 1) * Math.min(16, fast * 7))
        // Watching a baby she's just let go of, her eyes stay on it.
        if (watching) {
            if (HAND_FACES.includes(feeling())) feel('calm')
            wake()
            return
        }
        // Let go: her bottom, still shy about it; a pull she liked, satisfied and a slow blink; one
        // she didn't, relief (proud of having held, if it was a big one).
        if (p.kind === 'stretch' && goo.most > 0.4) play('snap', goo.most)
        if (p.zone && !watching) tilt.goal = { yaw: 0, pitch: 0, lean: 0 }
        if (p.zone) {
            const [face] = ZONES[p.zone][p.level ?? 0]
            if (p.zone === 'bottom') {
                feel('shy', 1400, 'happy')
                mark('love')
                blinkNow('twice')
                wake()
                return
            }
            if (!HAND_FACES.includes(face)) {
                feel('happy', 1400)
                blinkNow('slow')
                wake()
                return
            }
        }
        if (goo.most >= PLAY.proud && fresh('proud')) {
            felt('proud')
            // Proud once she's flowed back into herself, not while she's still flowing.
            setTimeout(() => {
                feel('proud', 1500, 'happy')
                float('proud', 1.3)
            }, 650)
            feel('calm')
        } else {
            feel('happy', 1000)
            blinkNow('twice')
        }
        wake()
    }
    cat.addEventListener('pointerup', letGo)
    cat.addEventListener('pointercancel', letGo)
    cat.addEventListener('lostpointercapture', letGo)

    // ---- leaving: she peeks toward the edge you left by
    document.documentElement.addEventListener('pointerleave', e => {
        // A lifted finger "leaves" too; only a mouse leaving the window is someone going away.
        if (e.pointerType !== 'mouse') return
        lamp.goal = rest()
        lamp.opts = tune.settle
        hand.on = false
        if (goo.held || feeling() === 'asleep') return
        const r = box()
        gaze.goal = {
            x: (e.clientX < innerWidth / 2 ? -1 : 1) * 0.9,
            y: e.clientY < r.top ? -0.6 : 0.2,
        }
        feel('peek', 1400)
        setTimeout(() => {
            gaze.goal = { x: 0, y: 0 }
            wake()
        }, 900)
        wake()
    })
    addEventListener('resize', () => {
        lamp.now = rest()
        lamp.last = { ...lamp.now }
        lamp.goal = { ...lamp.now }
        paintLight()
    })

    paintLight()

    // ---- waking: shown only if the core takes more than a beat. ?loading holds it up for QA.
    const waking = !room
        ? { ready() {} }
        : (() => {
              const holdForQA = new URLSearchParams(location.search).has('loading')
              const el = document.querySelector('.ring')
              const busy = document.querySelector('progress')
              // Ten lines of latitude on a globe tipped toward you and leaned, each with an arc in front and
              // a twin round the back, so wherever it's turned there are about ten. The globe rocks and each
              // arc drifts along its line at its own pace. Each is an engraver's line: it swells in front and
              // thins to nothing at its ends and toward the edge. On their own latitudes, no two ever meet.
              const canvas = el.querySelector('canvas'),
                  g = canvas.getContext('2d')
              const TAU = Math.PI * 2,
                  STEPS = 48,
                  DEG = Math.PI / 180,
                  TIP = 70 * DEG
              const tipped = v => Math.max(-TIP, Math.min(TIP, v))
              const ARCS = Array.from({ length: 20 }, (_, j) => {
                  const i = j % 10,
                      back = j >= 10,
                      f = (i * 0.618 + (back ? 0.75 : 0.3)) % 1
                  return {
                      lat: Math.asin(-0.9 + (1.8 * i) / 9),
                      home: (((i * 137.508) % 150) - 75 + (back ? 180 : 0)) * DEG,
                      span: (70 + 60 * f) * DEG,
                      drift: 6 + 5 * f,
                      phase: i * 2.4 + (back ? 1.3 : 0),
                  }
              })
              // Orbit: dragging it turns it in place, and a flick keeps turning and slows. It stays where
              // it's left; the idle sway carries on over it.
              const orbit = { yaw: 0, tip: 0, vyaw: 0, vtip: 0, held: null, last: 0 }
              // Only a primary press turns it (a right or ctrl click opens a menu and never lets go), and it
              // turns only while it holds the pointer, so a release it never sees can't leave it stuck.
              el.addEventListener('pointerdown', e => {
                  if (e.button !== 0 || e.ctrlKey) return
                  e.preventDefault()
                  el.setPointerCapture(e.pointerId)
                  orbit.held = { x: e.clientX, y: e.clientY, t: e.timeStamp }
                  orbit.vyaw = orbit.vtip = 0
                  el.classList.add('turning')
                  if (!raf) raf = requestAnimationFrame(loop)
              })
              el.addEventListener('pointermove', e => {
                  const h = orbit.held
                  if (!h || !el.hasPointerCapture(e.pointerId)) return
                  const per = Math.PI / SIZE,
                      dt = Math.max(1, e.timeStamp - h.t)
                  const dyaw = (e.clientX - h.x) * per,
                      dtip = (e.clientY - h.y) * per
                  orbit.yaw += dyaw
                  orbit.tip = tipped(orbit.tip + dtip)
                  orbit.vyaw = dyaw / dt
                  orbit.vtip = dtip / dt
                  orbit.held = { x: e.clientX, y: e.clientY, t: e.timeStamp }
              })
              function endTurn(e) {
                  if (!orbit.held) return
                  // Held still before letting go, it stays put rather than flinging off on an old move.
                  if (still.matches || (e?.timeStamp ?? performance.now()) - orbit.held.t > 80)
                      orbit.vyaw = orbit.vtip = 0
                  orbit.held = null
                  el.classList.remove('turning')
              }
              for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture'])
                  el.addEventListener(ev, endTurn)
              addEventListener('blur', () => endTurn())
              // Sized to her body (it spans about three quarters of her picture's width), centred on her.
              let SIZE, R, LINE
              const fit = () => {
                  const r = cat.getBoundingClientRect()
                  SIZE = Math.round(r.width)
                  R = SIZE * 0.36
                  LINE = 1.2 + SIZE * 0.002
                  el.style.width = el.style.height = `${SIZE}px`
                  el.style.translate = `${(r.left + r.width / 2 - SIZE / 2).toFixed(1)}px ${(r.top + r.height * ((48 - VIEW.y) / VIEW.height) - SIZE / 2).toFixed(1)}px`
              }
              fit()
              addEventListener('resize', fit)
              function draw(t) {
                  const ms = orbit.last ? Math.min(64, t * 1000 - orbit.last) : 16
                  orbit.last = t * 1000
                  if (!orbit.held) {
                      const keep = Math.exp(-ms / 450)
                      orbit.yaw += orbit.vyaw * ms
                      orbit.tip = tipped(orbit.tip + orbit.vtip * ms)
                      orbit.vyaw *= keep
                      orbit.vtip *= keep
                  }
                  const dpr = Math.min(3, devicePixelRatio || 1)
                  if (canvas.width !== Math.round(SIZE * dpr))
                      canvas.width = canvas.height = Math.round(SIZE * dpr)
                  g.setTransform(dpr, 0, 0, dpr, 0, 0)
                  g.clearRect(0, 0, SIZE, SIZE)
                  g.fillStyle = getComputedStyle(el).color
                  // Tipped toward you (a slow nod keeps it from looking pinned) and leaned to the left.
                  const tip = (20 + 5 * Math.sin((t * TAU) / 13)) * DEG + orbit.tip,
                      lean = 12 * DEG
                  const ct = Math.cos(tip),
                      st = Math.sin(tip),
                      cl = Math.cos(lean),
                      sl = Math.sin(lean)
                  const rock = (still.matches ? 0 : 30 * DEG * Math.sin((t * TAU) / 9)) + orbit.yaw
                  const at = (lat, lon) => {
                      const x = Math.cos(lat) * Math.sin(lon),
                          y0 = Math.sin(lat),
                          z0 = Math.cos(lat) * Math.cos(lon)
                      const y = y0 * ct - z0 * st,
                          z = y0 * st + z0 * ct
                      return [SIZE / 2 + R * (x * cl - y * sl), SIZE / 2 - R * (x * sl + y * cl), z]
                  }
                  for (const a of ARCS) {
                      const mid =
                          a.home +
                          rock +
                          (still.matches ? 0 : 18 * DEG * Math.sin((t * TAU) / a.drift + a.phase))
                      const pts = []
                      for (let k = 0; k <= STEPS; k++) {
                          const u = k / STEPS,
                              [x, y, z] = at(a.lat, mid + a.span * (u - 0.5))
                          pts.push([
                              x,
                              y,
                              (LINE *
                                  Math.sin(Math.PI * u) ** 0.35 *
                                  smooth(0, 0.22, z) *
                                  (0.65 + 0.35 * z)) /
                                  2,
                          ])
                      }
                      if (!pts.some(q => q[2] > 0.02)) continue
                      const left = [],
                          right = []
                      for (let k = 0; k <= STEPS; k++) {
                          const a0 = pts[Math.max(0, k - 1)],
                              a1 = pts[Math.min(STEPS, k + 1)]
                          let nx = a0[1] - a1[1],
                              ny = a1[0] - a0[0]
                          const l = Math.hypot(nx, ny) || 1,
                              w = pts[k][2]
                          nx /= l
                          ny /= l
                          left.push([pts[k][0] + nx * w, pts[k][1] + ny * w])
                          right.push([pts[k][0] - nx * w, pts[k][1] - ny * w])
                      }
                      g.beginPath()
                      left.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y)))
                      for (let k = right.length - 1; k >= 0; k--) g.lineTo(right[k][0], right[k][1])
                      g.closePath()
                      g.fill()
                  }
              }
              let raf = 0
              // With motion reduced it draws only while it's being turned.
              const loop = now => {
                  draw(now / 1000)
                  raf = !still.matches || orbit.held ? requestAnimationFrame(loop) : 0
              }
              let shown = false,
                  done = false
              function show() {
                  if (done || shown) return
                  shown = true
                  el.classList.add('on')
                  raf = requestAnimationFrame(loop)
              }
              function ready() {
                  if (done || holdForQA) return
                  done = true
                  busy.remove()
                  document.documentElement.classList.remove('waking')
                  if (!shown) {
                      el.remove()
                      return
                  }
                  el.classList.remove('on')
                  setTimeout(() => {
                      cancelAnimationFrame(raf)
                      el.remove()
                  }, 260)
              }
              if (holdForQA) show()
              else setTimeout(show, 350)
              // Never left waiting on a core that won't come: she shows as she was drawn.
              setTimeout(ready, 8000)
              return { ready }
          })()

    // Her clock: blinks, glances, the night outside and the idle countdown, started fresh.
    function startClock() {
        if (document.hidden) return
        clearTimeout(lid.timer)
        clearTimeout(gaze.idle)
        lid.timer = setTimeout(scheduleBlink, rand(800, 2200))
        gaze.idle = setTimeout(idleDart, rand(900, 2600))
        clearTimeout(nightTimer)
        const night = () => {
            nightFall()
            nightTimer = setTimeout(night, 60000)
        }
        night()
        flirtBeat()
        stir()
    }
    // Away (hidden, or left for another page): nothing ticks and nothing sounds. Back, or shown
    // after Chrome readied her unseen (an address-bar prerender, the back/forward cache), which can
    // drop the frame she asked for: a fresh frame, her face as it is now, and her clock started
    // again, so she never comes back already asleep.
    let hushed = false
    const away = () => {
        cancelAnimationFrame(frame)
        frame = 0
        clearTimeout(nightTimer)
        clearTimeout(handsTimer)
        clearInterval(flirt.beat)
        clearTimeout(lid.timer)
        clearTimeout(gaze.idle)
        for (const t of idleTimers) clearTimeout(t)
        idleTimers = []
        if (ears?.state === 'running') {
            hushed = true
            ears.suspend().catch(() => {})
        }
    }
    const revive = () => {
        if (!active || document.hidden) {
            away()
            return
        }
        cancelAnimationFrame(frame)
        frame = 0
        then = 0
        if (hushed) {
            hushed = false
            ears.resume().catch(() => {})
        }
        if (core && face.shown) {
            paintFace(performance.now())
            startClock()
        }
        wake()
    }
    addEventListener('pageshow', revive)
    addEventListener('pagehide', away)
    document.addEventListener('visibilitychange', revive)
    document.addEventListener('prerenderingchange', revive)
    // She's hidden till the core is in, so it's fetched straight away rather than when idle.
    import('./goo/open.js')
        .then(sealed => sealed.default())
        .then(async m => {
            core = m
            // The babies are drawn by the playground's flat host, on the same slice of the cores.
            Promise.all([import('./goo/flat.js'), import('./goo/marks.js')])
                .then(([f, mk]) => {
                    flatModules = { goo: m, flats: f.flats, marker: mk.marker }
                })
                .catch(() => {})
            face.names = core.face_moods()
            look = JSON.parse(core.emanata())
            // Her inks: her own gold, it taken toward white, white; then water and a soap film.
            const t = core.act_tints(),
                tint = at => [Rgb.r, Rgb.g, Rgb.b].map(c => Math.round(t[at + c] * 255)),
                light = t[MarkTints.light]
            const mix = (a, b, k) => a.map((v, i) => Math.round(v + (b[i] - v) * k))
            const gold = [226, 182, 92]
            const rgb = c => `rgb(${c.join(',')})`
            ink = FLAT
                ? [
                      'var(--goo)',
                      `color-mix(in oklab, var(--goo), #fff ${Math.round(light * 100)}%)`,
                      '#fff',
                      rgb(tint(MarkTints.water)),
                      rgb(tint(MarkTints.film)),
                  ]
                : [
                      'url(#eyeGold)',
                      rgb(mix(gold, [255, 255, 255], light)),
                      '#fff',
                      rgb(tint(MarkTints.water)),
                      rgb(tint(MarkTints.film)),
                  ]
            face.set = core.face_pick('cat', 0, -1, -1, Math.random(), -1)
            face.goal = core.face_asked('cat', face.set, 0, true)
            face.shown = core.face_eyes(face.goal, face.clock, false)
            paintFace(performance.now())
            wake()
            waking.ready()
            isReady()
            if (bodyEl)
                ('requestIdleCallback' in window ? requestIdleCallback : setTimeout)(() => {
                    if (!outline) sampleOutline()
                })
            startClock()
        })
        .catch(() => waking.ready())

    // The cursor on her invitation: she's smitten with it, as innocently as can be. She turns and leans
    // to it with her eyes on it, lids low and blushing, hearts drifting off her and a slow blink now
    // and then; off it, she's left happy and a little flustered.
    function flirtBeat() {
        clearInterval(flirt.beat)
        if (document.hidden || !flirt.on) return
        flirt.beat = setInterval(() => {
            mark('love')
            if (Math.random() < 0.5) blinkNow('slow')
            lid.rest = FLIRT.lids
            wake()
        }, FLIRT.every)
    }
    function smitten(el) {
        el.addEventListener('pointerenter', e => {
            if (e.pointerType !== 'mouse' || feeling() === 'asleep') return
            flirt.on = true
            feel('shy')
            lid.rest = FLIRT.lids
            mark('love')
            flirtBeat()
            lookAt(el)
        })
        el.addEventListener('pointerleave', () => {
            if (!flirt.on) return
            flirt.on = false
            clearInterval(flirt.beat)
            lid.rest = 1
            lookAt(null)
            feel('happy', 900)
            blinkNow('twice')
            wake()
        })
    }

    // Her eyes held on something on the page, her face turned and bowed to it, wherever it sits;
    // null lets them go back to the cursor.
    const held = { el: null }
    // Eager for what she's looking at: she rocks side to side on her spring, leaning into it, as
    // a child waiting for a treat (how fast, a second, and how far she turns and leans).
    const EAGER = { rate: 1.5, yaw: 0.28, lean: 0.14 }
    const eagerness = { on: false }
    function eager(on) {
        eagerness.on = on && !still.matches
        wake()
    }
    function lookAt(el) {
        held.el = el
        if (!el) {
            if (!watching) {
                tilt.goal = { yaw: 0, pitch: 0, lean: 0 }
                gaze.goal = { x: 0, y: 0 }
            }
            wake()
            return
        }
        const follow = () => {
            if (held.el !== el) return
            const r = el.getBoundingClientRect(),
                c = box()
            const dx = r.left + r.width / 2 - (c.left + c.width / 2),
                dy = r.top + r.height / 2 - (c.top + c.height * 0.55),
                l = Math.hypot(dx, dy) || 1
            gaze.goal = { x: (dx / l) * 0.95, y: Math.min(0.8, (dy / l) * 0.9) }
            // Turned only as far as it's off to her side: all the way from half her width out, and not
            // at all for something straight below her, however a pixel rounds.
            const rock = eagerness.on
                ? Math.sin((performance.now() / 1000) * EAGER.rate * Math.PI * 2)
                : 0
            tilt.goal = {
                yaw: Math.max(-1, Math.min(1, dx / (c.width / 2))) * FLIRT.turn + rock * EAGER.yaw,
                pitch: Math.max(0, (dy / l) * FLIRT.bow),
                lean: rock * EAGER.lean,
            }
            wake()
            requestAnimationFrame(follow)
        }
        follow()
    }

    // ---- a mark she draws: the core lays it out (`marks::laid`), loose as a hurried hand would
    // draw it and leaned, and says frame by frame (`marks::drawn`) the goo of its line, the blob
    // and drops leading it as the trail loader runs, and, once its time is up, how it leaves: its
    // line draining into a few of a goop's own soap bubbles that float up, wobble and pop. Here
    // its goo is only filled, and its bubbles drawn as a goop's are (marks.js), on sheets over the
    // window.
    //   rect    where (client pixels); turn: leaned that far (radians) about its middle
    //   scale   drawn that many times bigger than it's laid out, wobble with it
    //   width   its pen (laid-out pixels); loose: 0 neat, 1 sloppy; hold: seconds before it goes
    //   backward drawn the other way round; bubbles: how many it leaves as, and how big (client
    //            pixels, radius)
    //   colour  its ink (CSS), her own when not given
    const PIECE = 24,
        CONE = 1,
        ELLIPSE = 0,
        BOX = 3
    const drawing = []
    // Its bubbles are drawn as a goop's own are (marks.js), once that's in.
    let soap = null
    // Two sheets: one crisp, for the line; one where goo melts into goo (blurred together, then
    // cut back to a hard edge), for the blob and drops running at its tip and its bubbles.
    const MELT_ID = 'goop-mark-melt',
        MELT = 0.6
    let page = null,
        pen = null,
        melt = null,
        molten = null,
        blur = null
    function sheetOver() {
        const sheet = filter => {
            const c = Object.assign(document.createElement('canvas'), { ariaHidden: 'true' })
            c.style.cssText = `position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:2147483647${filter ? `;filter:url(#${MELT_ID})` : ''}`
            document.body.append(c)
            return [c, c.getContext('2d', { colorSpace: 'display-p3' }) || c.getContext('2d')]
        }
        const svg = document.createElementNS(SVG, 'svg')
        svg.setAttribute('aria-hidden', 'true')
        svg.style.cssText = 'position:fixed;width:0;height:0'
        svg.innerHTML = `<filter id="${MELT_ID}" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="2"/><feColorMatrix values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 0 0 0 18 -7"/></filter>`
        document.body.append(svg)
        blur = svg.querySelector('feGaussianBlur')
        ;[page, pen] = sheet(false)
        ;[melt, molten] = sheet(true)
    }
    function draw(
        shape,
        rect,
        {
            hold = 1.6,
            scale = 1,
            width = NaN,
            loose = 0,
            turn = 0,
            backward = false,
            bubbles = [1, 24],
            colour = null,
            stay = false,
        } = {},
    ) {
        if (!core?.mark_plan) return
        if (!inks) resolveInks()
        if (!page) sheetOver()
        const now = performance.now() / 1000,
            k = 1 / scale,
            ask = new Float64Array(MarkAsk.size)
        ask[MarkAsk.shape] = core.mark_shape(shape)
        ask[MarkAsk.boxed] = 1
        ask[MarkAsk.rect + Rect.x] = rect.left * k
        ask[MarkAsk.rect + Rect.y] = rect.top * k
        ask[MarkAsk.rect + Rect.w] = rect.width * k
        ask[MarkAsk.rect + Rect.h] = rect.height * k
        ask[MarkAsk.dice + Xy.x] = Math.random()
        ask[MarkAsk.dice + Xy.y] = Math.random()
        ask[MarkAsk.hold] = hold
        ask[MarkAsk.width] = width
        ask[MarkAsk.now] = now
        ask[MarkAsk.loose] = loose
        ask[MarkAsk.turn] = turn
        ask[MarkAsk.backward] = backward ? 1 : 0
        const plan = core.mark_plan(ask, new Float64Array(0))
        if (!plan) return
        const head = plan.head
        blur.setAttribute('stdDeviation', (head[MarkLaid.pen] * scale * MELT).toFixed(2))
        drawing.push({
            start: now,
            stay,
            popped: Array(bubbles[0]).fill(null),
            draw: head[MarkLaid.draw],
            until: head[MarkLaid.until],
            pen: head[MarkLaid.pen],
            counts: plan.counts,
            points: plan.points,
            scale,
            phase: Math.random() * 6,
            bubbles: [bubbles[0], bubbles[1] * k],
            colour: colour ?? inks.body,
        })
        if (drawing.length === 1) requestAnimationFrame(inking)
    }
    function dab(path, x, y, r) {
        path.moveTo(x + r, y)
        path.arc(x, y, r, 0, Math.PI * 2)
    }
    // `n` pieces of goo from `all` as one shape.
    function shapeOf(all, n) {
        const path = new Path2D()
        for (let i = 0; i < n; i++) {
            const q = all.subarray(i * PIECE, i * PIECE + PIECE)
            if (q[0] === CONE) {
                const [ax, ay, ra, bx, by, rb] = q.subarray(8, 14)
                const steps = Math.max(
                    1,
                    Math.ceil(Math.hypot(bx - ax, by - ay) / Math.max(0.5, Math.min(ra, rb) * 0.5)),
                )
                for (let j = 0; j <= steps; j++)
                    dab(
                        path,
                        ax + ((bx - ax) * j) / steps,
                        ay + ((by - ay) * j) / steps,
                        ra + ((rb - ra) * j) / steps,
                    )
            } else if (q[0] === BOX) {
                path.roundRect(q[8], q[9], q[10], q[11], q[12])
            } else if (q[0] === ELLIPSE) {
                path.moveTo(q[8] + q[10], q[9])
                path.ellipse(q[8], q[9], q[10], q[11], 0, 0, Math.PI * 2)
            } else dab(path, q[1], q[2], q[3])
        }
        return path
    }
    // Its line.
    function line(g, d, all, n) {
        g.fillStyle = d.colour
        g.fill(shapeOf(all, n))
    }
    // A drawing now as the core takes it (`MarkNow`): led by drops as it's drawn, leaving as
    // bubbles, which stay in the window when it does.
    const nowOf = (d, now) => {
        const of = new Float64Array(MarkNow.size)
        of[MarkNow.now] = now
        of[MarkNow.start] = d.start
        of[MarkNow.draw] = d.draw
        of[MarkNow.until] = d.until
        of[MarkNow.pen] = d.pen
        of[MarkNow.exit] = core.mark_exit('bubbles')
        of[MarkNow.lead] = 1
        of[MarkNow.phase] = d.phase
        of[MarkNow.bubbles] = d.bubbles[0]
        of[MarkNow.bubble] = d.bubbles[1]
        of[MarkNow.point] = 1 / d.scale
        if (d.stay) {
            of[MarkNow.room + Xy.x] = innerWidth / d.scale
            of[MarkNow.room + Xy.y] = innerHeight / d.scale
        }
        return of
    }
    // How long ago a hand popped each of its bubbles.
    const popsOf = (d, now) =>
        Float64Array.from(d.popped, at => (at == null ? -1 : at === 'split' ? NaN : now - at))
    // Bubbles split off by a tap, out on their own in the page's foam (`goo-bubbles`, in the
    // window's points): they float up, bump and hold together. Each one's bubble size, by its number.
    let foam = null
    const sizes = new Map()
    let stepped = 0
    const foamed = () => {
        foam ??= new core.Foam(innerWidth, innerHeight)
        return foam
    }
    addEventListener('resize', () => foam?.resize(innerWidth, innerHeight))
    // A tap on a bubble splits it into littler ones that stay; a long press pops it, with its
    // film's marks. A bubble too little to split pops on a tap too. Anywhere else, the page has
    // the click.
    const LONG = 450
    // The bubble under a point: a roaming one, or one a heart left as. Each knows where it is,
    // how big, and the bubble size it's measured by.
    const bubbleAt = (x, y, now) => {
        const id = foam ? foam.at(x, y) : -1
        if (id >= 0) {
            const f = foam.frame(now)
            for (let q = 0; q < f.length; q += 6)
                if (f[q] === Number(id))
                    return {
                        roamer: f[q],
                        x: f[q + 1],
                        y: f[q + 2],
                        radius: f[q + 3],
                        size: sizes.get(f[q]),
                    }
        }
        for (const d of drawing) {
            if (now < d.until) continue
            const at = core.mark_bubbles_at(nowOf(d, now), d.counts, d.points, popsOf(d, now))
            for (let q = 0; q + MarkBubble.size <= at.length; q += MarkBubble.size) {
                const bx = at[q + MarkBubble.at + Xy.x] * d.scale,
                    by = at[q + MarkBubble.at + Xy.y] * d.scale,
                    br = at[q + MarkBubble.r] * d.scale
                if (Math.hypot(x - bx, y - by) <= br * 1.15)
                    return {
                        d,
                        k: at[q + MarkBubble.k],
                        x: bx,
                        y: by,
                        radius: br,
                        size: d.bubbles[1] * d.scale,
                    }
            }
        }
        return null
    }
    const popAt = (hit, now) => {
        if (hit.roamer != null) foam.pop(hit.roamer, now)
        else hit.d.popped[hit.k] = now
        play('snap', 0.5)
    }
    const split = (hit, now) => {
        const f = foamed()
        // A heart's bubble joins the foam first, where it was, then splits there.
        let id = hit.roamer
        if (id == null) {
            id = f.add(hit.x, hit.y, hit.radius, 0, 0, now)
            sizes.set(id, hit.size)
        }
        const before = new Set()
        const was = f.frame(now)
        for (let q = 0; q < was.length; q += 6) before.add(was[q])
        if (!f.split(id, hit.size, now)) {
            if (hit.roamer == null) hit.d.popped[hit.k] = 'split'
            play('snap', 0.5)
            requestAnimationFrame(inking)
            return
        }
        if (hit.roamer == null) hit.d.popped[hit.k] = 'split'
        const now_ = f.frame(now)
        for (let q = 0; q < now_.length; q += 6)
            if (!before.has(now_[q])) sizes.set(now_[q], hit.size)
        play('snap', 0.25)
        requestAnimationFrame(inking)
    }
    addEventListener(
        'pointerdown',
        e => {
            const now = performance.now() / 1000
            const hit = bubbleAt(e.clientX, e.clientY, now)
            if (!hit) return
            e.stopImmediatePropagation()
            e.preventDefault()
            const press = setTimeout(() => {
                removeEventListener('pointerup', tap, true)
                popAt(hit, performance.now() / 1000)
            }, LONG)
            const tap = () => {
                clearTimeout(press)
                split(hit, performance.now() / 1000)
            }
            addEventListener('pointerup', tap, { capture: true, once: true })
        },
        { capture: true },
    )
    function inking() {
        const dpr = Math.min(2, devicePixelRatio || 1),
            now = performance.now() / 1000
        const w = Math.round(innerWidth * dpr),
            h = Math.round(innerHeight * dpr)
        for (const [c, g] of [
            [page, pen],
            [melt, molten],
        ]) {
            if (c.width !== w || c.height !== h) {
                c.width = w
                c.height = h
            }
            g.setTransform(1, 0, 0, 1, 0, 0)
            g.clearRect(0, 0, w, h)
        }
        for (let m = 0; m < drawing.length; m++) {
            const d = drawing[m]
            for (const g of [pen, molten]) g.setTransform(dpr * d.scale, 0, 0, dpr * d.scale, 0, 0)
            const f = core.mark_frame(nowOf(d, now), d.counts, d.points, popsOf(d, now))
            if (!f) {
                drawing.splice(m--, 1)
                continue
            }
            const pieces = Float64Array.from(f.goo)
            line(pen, d, pieces, f.ink)
            if (f.lead) {
                molten.fillStyle = d.colour
                molten.fill(shapeOf(pieces.subarray(f.ink * PIECE), f.lead))
            }
            if (f.bubbles.length) {
                soap ??= flatModules?.marker(core)
                soap?.(pen, f.bubbles, 0, 0, [1, 1, 1])
            }
        }
        if (foam?.count()) {
            foam.step(stepped ? Math.min(now - stepped, 1 / 20) : 1 / 60, now)
            stepped = now
            pen.setTransform(dpr, 0, 0, dpr, 0, 0)
            const all = foam.frame(now)
            // Each live bubble drawn only inside its cell of the foam's power diagram, so where
            // two share a wall its film stops there; the walls are drawn once, after.
            const cells = foam.cells()
            let c = 0
            for (let q = 0; q < all.length; q += 6) {
                const [id, x, y, r, age, popped] = all.subarray(q, q + 6)
                const f = core.mark_floating(
                    Float64Array.from([x, y, r, age, id, sizes.get(id) ?? r, 1 / dpr, popped]),
                )
                let clipped = false
                if (popped < 0) {
                    const n = cells[c++]
                    if (n >= 3) {
                        pen.save()
                        pen.beginPath()
                        for (let v = 0; v < n; v++)
                            pen.lineTo(cells[c + v * 2], cells[c + v * 2 + 1])
                        pen.closePath()
                        pen.clip()
                        clipped = true
                    }
                    c += n * 2
                }
                if (f[0]) {
                    sizes.delete(id)
                    if (clipped) pen.restore()
                    continue
                }
                soap ??= flatModules?.marker(core)
                soap?.(pen, f.subarray(1), 0, 0, [1, 1, 1])
                if (clipped) pen.restore()
            }
            const walls = foam.walls()
            pen.lineWidth = 1.1
            pen.lineCap = 'round'
            pen.strokeStyle = 'rgba(255, 255, 255, 0.7)'
            for (let w = 0; w < walls.length; w += 5) {
                const [ax, ay, bx, by, bow] = walls.subarray(w, w + 5)
                const len = Math.hypot(bx - ax, by - ay) || 1
                // The bow, off the middle at right angles: a quadratic's control sits twice as far.
                const mx = (ax + bx) / 2 - ((by - ay) / len) * bow * 2,
                    my = (ay + by) / 2 + ((bx - ax) / len) * bow * 2
                pen.beginPath()
                pen.moveTo(ax, ay)
                pen.quadraticCurveTo(mx, my, bx, by)
                pen.stroke()
            }
        } else stepped = 0
        if (drawing.length || foam?.count()) requestAnimationFrame(inking)
        else
            for (const g of [pen, molten]) {
                g.setTransform(1, 0, 0, 1, 0, 0)
                g.clearRect(0, 0, w, h)
            }
    }

    // A colour of the app's goops by its name, as its palette has it (none till the core is in).
    const colour = name => core?.goop_colour(name) ?? ''

    // Squeezed down on herself (her squish, from above, as a hug does), or let go with 1. Only a
    // hand squeezes her when motion is reduced.
    function squeeze(amount) {
        if (still.matches && amount !== 1) return
        squish.on = amount !== 1
        squish.angle = Math.PI / 2
        squish.goal = amount
        wake()
    }

    // dev:start (only while working on her: build.py dist leaves it out)
    if (['127.0.0.1', 'localhost'].includes(location.hostname)) {
        window.goopLamp = {
            tune,
            paint: paintLight,
            feel: (n, h) => feel(n, h),
            emanate,
            blink: blinkNow,
            tilt: (g, b) => {
                if (gyro.base == null) gyro.base = 45
                onTilt(g, b)
            },
            handfuls,
            play: (cue, force) => play(cue, force),
            cues: () => flatModules?.goo?.sound_cues?.(),
            babies: () => babies.map(b => b.phase),
            babyAt: () =>
                babies.map(b => {
                    const to = b.band ? bandEnd(b) : onHerNow(edgeNear(b.x, b.y))
                    return [
                        b.phase,
                        +b.x.toFixed(1),
                        +b.y.toFixed(1),
                        +to.x.toFixed(1),
                        +to.y.toFixed(1),
                        +b.r.toFixed(2),
                    ]
                }),
            mood: () => feeling(),
            look: (x, y) => {
                gaze.goal = { x, y }
                wake()
            },
            turn: (yaw, pitch = 0) => {
                tilt.goal = { yaw, pitch, lean: 0 }
                wake()
            },
            lids: k => {
                lid.rest = k
                wake()
            },
            mark: name => mark(name),
            burst: n => {
                const spots = (outline || []).filter(([, y]) => y < 66)
                for (let q = 0; q < n; q++)
                    setTimeout(() => {
                        const [ex, ey] = spots[Math.floor(Math.random() * spots.length)]
                        const dx = ex - 50,
                            dy = ey - 56,
                            l = Math.hypot(dx, dy) || 1
                        bud(
                            ex + (dx / l) * 2,
                            ey + (dy / l) * 2,
                            dx / l,
                            dy / l,
                            { spot: edgeSpot(ex, ey), on: 1 },
                            null,
                            Math.random() * 20,
                        )
                        wake()
                    }, q * 90)
            },
            shake: () => shaken(),
            baby: (x = 30, id = null) => {
                const g = freeHandful()
                g.at = { x, y: 70 }
                g.pos = { x: -16, y: 4 }
                pinch(g, id)
            },
            party: () => party(),
            night: on => {
                document.documentElement.classList.toggle('night', on)
            },
            sleep: () => {
                feel('asleep')
                shows.zs = performance.now() / 1000
                wake()
            },
        }
        if (room)
            document.head.append(
                Object.assign(document.createElement('script'), { src: '/dev-tune.js' }),
            )
    }
    // dev:end

    // Anything a page has her cheer for: she celebrates, and goo confetti flies.
    // It answers how long she celebrates for.
    const CELEBRATION = 1600
    function celebrate() {
        feel('celebrate', CELEBRATION, 'happy')
        float('excited', 1)
        party()
        return CELEBRATION
    }
    return {
        setActive(value) {
            if (active === value) return
            active = value
            revive()
        },
        feel,
        party,
        celebrate,
        float,
        blink: blinkNow,
        smitten,
        lookAt,
        eager,
        squeeze,
        draw,
        ready,
        colour,
    }
}
