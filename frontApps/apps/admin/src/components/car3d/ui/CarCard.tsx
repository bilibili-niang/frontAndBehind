/**
 * 车型卡片组件
 */

import { defineComponent } from 'vue'
import type { CarModel } from '@/types/car3d'
import './CarCard.scss'

export default defineComponent({
  name: 'CarCard',
  props: {
    car: {
      type: Object as () => CarModel,
      required: true
    },
    isActive: {
      type: Boolean,
      default: false
    }
  },
  emits: ['select'],
  setup(props, { emit }) {
    const handleClick = () => {
      emit('select', props.car)
    }

    return () => (
      <div
        class={['car-card', { 'car-card--active': props.isActive }]}
        onClick={handleClick}
      >
        <div class="car-card__image">
          <div class="car-card__placeholder">
            <span class="car-card__placeholder-icon">🚗</span>
          </div>
        </div>

        <div class="car-card__info">
          <div class="car-card__name">{props.car.name}</div>
          <div class="car-card__brand">{props.car.brand}</div>
          <div class="car-card__slogan">{props.car.slogan}</div>
        </div>

        <div class="car-card__footer">
          <div class="car-card__price">
            <span class="car-card__price-symbol">¥</span>
            <span class="car-card__price-value">
              {(props.car.basePrice / 10000).toFixed(1)}万
            </span>
            <span class="car-card__price-suffix">起</span>
          </div>
          <button class="car-card__btn">
            立即探索
          </button>
        </div>

        {props.car.features.length > 0 && (
          <div class="car-card__features">
            {props.car.features.slice(0, 3).map((feature, index) => (
              <span key={index} class="car-card__feature">
                {feature}
              </span>
            ))}
          </div>
        )}
      </div>
    )
  }
})
