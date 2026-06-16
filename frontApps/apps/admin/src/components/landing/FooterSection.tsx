import { defineComponent } from 'vue'
import { LANDING_FULL_NAME, LANDING_COPYRIGHT } from '@/constants'
import './FooterSection.scss'

export default defineComponent({
  name: 'FooterSection',
  setup() {
    return () => (
      <footer class="footer-section" id="about" data-animate="fade-up" data-animate-delay="400">
        <div class="footer-section__inner">
          <div class="footer-section__brand">
            <span class="footer-section__name">{LANDING_FULL_NAME}</span>
          </div>
          <p class="footer-section__copyright">
            {LANDING_COPYRIGHT}
          </p>
          <div class="footer-section__links">
            <a class="footer-section__link" href="#">联系我们</a>
            <span class="footer-section__sep">|</span>
            <a class="footer-section__link" href="#">隐私政策</a>
            <span class="footer-section__sep">|</span>
            <a class="footer-section__link" href="#">服务条款</a>
            <span class="footer-section__sep">|</span>
            <span class="footer-section__icp">ICP备XXXXXXXX号</span>
          </div>
        </div>
      </footer>
    )
  }
})
