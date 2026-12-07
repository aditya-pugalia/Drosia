import Swiper from 'swiper';
import {Mousewheel, Keyboard, EffectCreative} from 'swiper/modules';
import 'swiper/css';
import 'swiper/css/effect-creative';

import gsap from 'gsap';

// random look for each card, picked ONCE (picking every frame would make them jitter)
const MAX_TILT = 8      // biggest tilt in degrees, either direction
const MAX_SHIFT = 22    // biggest sideways nudge in px, either direction
const rand = (max) => (Math.random() * 2 - 1) * max
const tilts  = [...Array(6)].map(() => rand(MAX_TILT))
const shifts = [...Array(6)].map(() => rand(MAX_SHIFT))

const swiper = new Swiper('.swiper', {
  modules: [Mousewheel, Keyboard, EffectCreative],
  direction: 'vertical',
  loop: true,
  mousewheel: true,
  keyboard: true,
  effect: 'creative',
  creativeEffect: {
    // each step away from the front moves a card 50px up or down; size is handled below with CSS `scale`
    prev: {
      translate: [0, 50, 0],
    },
    next: {
      translate: [0, -50, 0],
    },
    limitProgress: 3,
  },
  on: {
    setTranslate(swiper) {
        swiper.slides.forEach(slide => {
            const a = Math.abs(slide.progress);
            const f = 1-Math.min(a, 1);
            gsap.set(slide, {
                boxShadow: [
                    `0 ${8 + 28 * f}px ${20 + 50 * f}px rgba(0, 0, 0, ${0.35 + 0.6 * f})`,
                    `0 ${-6 - 22 * f}px ${16 + 40 * f}px rgba(0, 0, 0, ${0.2 + 0.7 * f})`,
                    `0 0 ${6 + 14 * f}px ${2 * f}px rgba(0, 0, 0, ${0.3 + 0.5 * f})`,
                    `0 0 0 1px rgba(255, 255, 255, 0.08)`
                ].join(', '),
            })

            // loop mode makes duplicate slides, so read the original card number (0-5) from the slide itself
            const i = Number(slide.dataset.swiperSlideIndex)
            const k = Math.min(a, 1)   // 0 for the front card, 1 once it's a step back

            // CSS `rotate` and `translate` are separate from `transform`, so they don't clash with Swiper
            slide.style.scale     = `${1 - 0.1 * k}`    // front card full size, every card behind it 90%
            slide.style.rotate    = `${tilts[i] * k}deg`
            slide.style.translate = `${shifts[i] * k}px 0`
        })
    }
  }
})