# -*- coding: utf-8 -*-
"""规范整改：包根导出补齐 + 深路径切换 + rgba(var()) 改 color-mix + 删死代码。"""
import io, os

ROOT = r'P:/frontAndBehind/frontApps/packages'

def load(p): return io.open(os.path.join(ROOT, p), encoding='utf-8').read()
def save(p, s): io.open(os.path.join(ROOT, p), 'w', encoding='utf-8', newline='').write(s)
def rep(p, pairs):
    s = load(p)
    for old, new in pairs:
        assert old in s, (p, old[:70])
        s = s.replace(old, new, 1)
    save(p, s)
    print('patched', p)

# ===== 1. 包根导出补齐 =====
rep('core/lib.ts', [(
"""export { default as emitter } from './src/utils/emitter'""",
"""export { default as emitter } from './src/utils/emitter'
// ===== 页面级导出（2026-10-23 规范整改：消除业务侧 @pkg/core/src/ 深路径引用）=====
export { default as AccountPage } from './src/views/permission/account'
export { default as RolePage } from './src/views/permission/role'
export { default as UserRolePage } from './src/views/permission/user-role'
export { default as AccountTable } from './src/views/account/index'
export { $accountUpdate, $accountDetail, $changePassword } from './src/api/account'
export { default as LegoImageUploader } from './src/components/image-uploader'
export { default as useVideoPreview } from './src/hooks/useVideoPreview'""")])

rep('jsf/lib.ts', [(
"""export { validateForm } from './src/utils/validate'""",
"""export { validateForm } from './src/utils/validate'
export { defineSchema } from './src/utils/schema'
export { default as Collapse } from './src/components/collapse'
export type { FunctionalWidgetProps } from './src/types/schema'""")])

rep('decoration/lib.ts', [(
"""export { registerDecorationActions } from './src/actions/register'""",
"""export { registerDecorationActions } from './src/actions/register'
export { default as ImageModalManifest } from './src/render-components/common-components/image-modal/manifest'
export { default as ImageModalRender } from './src/render-components/common-components/image-modal/render'""")])

rep('resume/lib.ts', [(
"""import { ROUTE_META_PURE, type IRoute } from '@pkg/core'""",
"""import { ROUTE_META_PURE, type IRoute } from '@pkg/core'

export { default as ResumeHome } from './src/views/resume/home'""")])

# ===== 2. apps 层深路径 → 根导出 =====
A = 'P:/frontAndBehind/frontApps/apps/admin/src'
def rep_abs(p, pairs):
    s = io.open(p, encoding='utf-8').read()
    for old, new in pairs:
        assert old in s, (p, old[:70])
        s = s.replace(old, new, 1)
    io.open(p, 'w', encoding='utf-8', newline='').write(s)
    print('patched', os.path.relpath(p, ROOT))

rep_abs(A + '/components/resumeHomeShell/index.tsx', [
    ("import ResumeHome from '@pkg/resume/src/views/resume/home'", "import { ResumeHome } from '@pkg/resume'")])
rep_abs(A + '/composables/useUserDropdown.ts', [
    ("import emitter from '@pkg/core/src/utils/emitter'", "import { emitter } from '@pkg/core'")])
rep_abs(A + '/views/permission/account/index.tsx', [
    ("import AccountPage from '@pkg/core/src/views/permission/account'", "import { AccountPage } from '@pkg/core'")])
rep_abs(A + '/views/permission/role/index.tsx', [
    ("import RolePage from '@pkg/core/src/views/permission/role'", "import { RolePage } from '@pkg/core'")])
rep_abs(A + '/views/permission/user-role/index.tsx', [
    ("import UserRolePage from '@pkg/core/src/views/permission/user-role'", "import { UserRolePage } from '@pkg/core'")])
rep_abs(A + '/views/setting/account/index.tsx', [
    ("import AccountTable from '@pkg/core/src/views/account/index'", "import { AccountTable } from '@pkg/core'")])
rep_abs(A + '/views/setting/profile/index.tsx', [
    ("import useUserStore from '@pkg/core/src/stores/user'", "import { useUserStore } from '@pkg/core'"),
    ("import { $accountUpdate, $accountDetail, $changePassword } from '@pkg/core/src/api/account'",
     "import { $accountUpdate, $accountDetail, $changePassword } from '@pkg/core'"),
    ("import LegoImageUploader from '@pkg/core/src/components/image-uploader'", "import { LegoImageUploader } from '@pkg/core'")])
rep_abs(A + '/App.tsx', [
    ("import('@pkg/core/src/utils/emitter')", "import('@pkg/core').then(m => m.emitter)") if False else
    ("    import('@pkg/core/src/utils/emitter').then(({ default: emitter }) => {",
     "    import('@pkg/core').then(({ emitter }) => {")])

# ===== 3. 包间深路径 → 根导出（core↔jsf/decoration 既有耦合，先消深路径形态）=====
rep('core/src/components/elevator-scroll/index.tsx', [
    ("import Collapse from '@pkg/jsf/src/components/collapse'", "import { Collapse } from '@pkg/jsf'")])
rep('core/src/hooks/useCommonSelector/index.tsx', [
    ("import { type FunctionalWidgetProps } from '@pkg/jsf/src/types/schema'", "import { type FunctionalWidgetProps } from '@pkg/jsf'")])
rep('core/src/hooks/useAction/actions/image-modal.tsx', [
    ("import ImageModalManifest from '@pkg/decoration/src/render-components/common-components/image-modal/manifest'",
     "import { ImageModalManifest } from '@pkg/decoration'"),
    ("import ImageModal from '@pkg/decoration/src/render-components/common-components/image-modal/render'",
     "import { ImageModalRender as ImageModal } from '@pkg/decoration'")])
rep('jsf/src/theme/default/widgets/video/index.tsx', [
    ("import useVideoPreview from '@pkg/core/src/hooks/useVideoPreview'", "import { useVideoPreview } from '@pkg/core'")])

# decoration 自引用改相对路径
SELF = [
 ('decoration/src/canvas-components/common/images-side-slide/manifest.tsx',
  "import { manifest as titleManifest } from '@pkg/decoration/src/canvas-components/common/title/render'",
  "import { manifest as titleManifest } from '../title/render'"),
 ('decoration/src/canvas-components/common/images-side-slide/render.tsx',
  "import Title from '@pkg/decoration/src/canvas-components/common/title/render'",
  "import Title from '../title/render'"),
 ('decoration/src/render-components/common-components/images-side-slide/manifest.tsx',
  "import { manifest as titleManifest } from '@pkg/decoration/src/canvas-components/common/title/render'",
  "import { manifest as titleManifest } from '../../canvas-components/common/title/render'"),
 ('decoration/src/render-components/common-components/images-side-slide/render.tsx',
  "import Title from '@pkg/decoration/src/canvas-components/common/title/render'",
  "import Title from '../../canvas-components/common/title/render'"),
]
for f, old, new in SELF:
    s = load(f)
    assert old in s, f
    save(f, s.replace(old, new, 1))
    print('self-rel', f)

# defineSchema（jsf 根导出已补）批量切换 decoration 内 7 处
for dirpath, dirnames, filenames in os.walk(os.path.join(ROOT, 'decoration/src')):
    for fn in filenames:
        if not fn.endswith(('.ts', '.tsx')):
            continue
        fp = os.path.join(dirpath, fn)
        s = io.open(fp, encoding='utf-8').read()
        if "@pkg/jsf/src/utils/schema" in s:
            s = s.replace("import { defineSchema } from '@pkg/jsf/src/utils/schema'", "import { defineSchema } from '@pkg/jsf'")
            save(os.path.relpath(fp, ROOT), s)
            print('defineSchema', os.path.relpath(fp, ROOT))

# ===== 4. R12 rgba(var()) → color-mix / 直取变量 =====
rep('ui/src/components/resource-card/index.scss', [
    ("inset rgba(var(--color-white-rgb), 0.5)", "inset color-mix(in srgb, rgb(var(--color-white-rgb)) 50%, transparent)")])
rep('mini-app/apps/admin/src/packageA/community/detail/style.scss', [
    ("box-shadow: 0 6px 16px rgba(var(--ice-color-primary-rgb, 0,0,0), 0.35);",
     "box-shadow: 0 6px 16px color-mix(in srgb, var(--ice-color-primary, #3370ff) 35%, transparent);")])
rep('mini-app/packages/core/src/hooks/useLoading/style.scss', [
    ("background-color: rgba(var(--bg), 1);", "background-color: var(--bg);")])
rep('mini-app/packages/core/src/hooks/useToast/style.scss', [
    ("background-color: rgba(var(--bg), 0.8);", "background-color: color-mix(in srgb, var(--bg) 80%, transparent);")])

# ===== 5. R4 apps 层直接 antd =====
# baseApp：theme 走 @pkg/ui（lib.ts export * from antd 已含 theme）
rep('../apps/admin/src/components/baseApp/index.tsx'.replace('../', 'P:/frontAndBehind/frontApps/'), [
    ("import { theme as antdTheme } from 'ant-design-vue'", "import { theme as antdTheme } from '@pkg/ui'")])
# jsf day-picker：jsf 为底层渲染器（与 ui 平级），保留 antd 直引——文档标注存量豁免
# plugins/index.ts：无任何消费方（死代码）删除
dead = os.path.join(ROOT, '../apps/admin/src/plugins/index.ts'.replace('../', ''))
dead = r'P:/frontAndBehind/frontApps/apps/admin/src/plugins/index.ts'
if os.path.exists(dead):
    os.remove(dead)
    print('removed dead plugins/index.ts')
print('ALL DONE')
