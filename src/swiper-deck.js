import Swiper from 'swiper';
import {Mousewheel, Keyboard, EffectCreative} from 'swiper/modules';
import 'swiper/css';
import 'swiper/css/effect-creative';

import gsap from 'gsap';

const MAX_TILT = 8
const MAX_SHIFT = 22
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

            const i = Number(slide.dataset.swiperSlideIndex)
            const k = Math.min(a, 1)

            slide.style.scale     = `${1 - 0.1 * k}`
            slide.style.rotate    = `${tilts[i] * k}deg`
            slide.style.translate = `${shifts[i] * k}px 0`
        })
    }
  }
})