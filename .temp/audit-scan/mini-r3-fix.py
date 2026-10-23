# -*- coding: utf-8 -*-
"""mini-app R3 深路径整改：包根导出补齐 + 15 处切根导入"""
import io, os

ROOT = r'P:/frontAndBehind/mini-app/packages'

def load(p): return io.open(os.path.join(ROOT, p), encoding='utf-8').read()
def save(p, s): io.open(os.path.join(ROOT, p), 'w', encoding='utf-8', newline='').write(s)
def rep(p, pairs):
    s = load(p)
    for old, new in pairs:
        assert old in s, (p, old[:70])
        s = s.replace(old, new, 1)
    save(p, s)
    print('patched', p)

A = r'P:/frontAndBehind/mini-app/apps/admin/src'

# 1. core/lib.ts 追加导出
s = load('core/lib.ts')
anchor = "export * from './src/utils/router'"
assert anchor in s
s = s.replace(anchor, anchor + """
// ===== 页面级导出（2026-10-23 规范整改：消除 @pkg/core/src/ 深路径引用）=====
export { sendMessageCode, authMessageCode, $getWxacodeUnlimit } from './src/api'
export { ModalActions } from './src/hooks/useModal/useModalActions'
export { default as EmptyStatus } from './src/components/empty-status'
export { default as Iconfont } from './src/components/iconfont'
export { default as tabBarDemo } from './src/components/tab-bar/demo.json'""", 1)
save('core/lib.ts', s)
print('core/lib.ts exports added')

# 2. deck/src/index.ts 追加导出
s = load('deck/src/index.ts')
s = s.rstrip() + "\nexport { default as DeckTitle } from './components/title'\nexport { openImageModal } from './components/image-modal'\n"
save('deck/src/index.ts', s)
print('deck/src/index.ts exports added')

# 3. 消费方切根导入
rep_abs_pairs = [
 (A + r'\components\deck\goods-swiper\index.tsx',
  "import Title from '@pkg/deck/src/components/title'",
  "import { DeckTitle as Title } from '@pkg/deck'"),
 (A + r'\components\deck\scope\login\index.tsx',
  "import { sendMessageCode } from '@pkg/core/src/api'",
  "import { sendMessageCode } from '@pkg/core'"),
 (A + r'\components\deck\scope\login\index.tsx',
  "import { authMessageCode } from '@pkg/core/src/api'",
  "import { authMessageCode } from '@pkg/core'"),
 (A + r'\packageA\goods\poster\index.tsx',
  "import { $getWxacodeUnlimit } from '@pkg/core/src/api'",
  "import { $getWxacodeUnlimit } from '@pkg/core'"),
 (A + r'\components\deck\search\index.tsx',
  "import Iconfont from '@pkg/core/src/components/iconfont'",
  "import { Iconfont } from '@pkg/core'"),
 (A + r'\packageA\goods\detail\base-info\index.tsx',
  "import { $getWxacodeUnlimit } from '@pkg/core/src/api'",
  "import { $getWxacodeUnlimit } from '@pkg/core'"),
 (A + r'\packageA\order\detail\coupon\useCouponAudit.tsx',
  "import { ModalActions } from '@pkg/core/src/hooks/useModal/useModalActions'",
  "import { ModalActions } from '@pkg/core'"),
 (A + r'\packageA\posterMaking\create\dataProcessing\index.ts',
  "import { $getWxacodeUnlimit } from '@pkg/core/src/api'",
  "import { $getWxacodeUnlimit } from '@pkg/core'"),
 (A + r'\packageA\posterMaking\list\index.tsx',
  "import { $getWxacodeUnlimit } from '@pkg/core/src/api'",
  "import { $getWxacodeUnlimit } from '@pkg/core'"),
 (A + r'\packageMain\index.tsx',
  "import demo from '@pkg/core/src/components/tab-bar/demo.json'",
  "import { tabBarDemo as demo } from '@pkg/core'"),
 (A + r'\packageMain\tab-pages\category\index.tsx',
  "import EmptyStatus from '@pkg/core/src/components/empty-status'",
  "import { EmptyStatus } from '@pkg/core'"),
 (A + r'\packageOther\settings\index.tsx',
  "import Icon from '@pkg/ui/src/components/icon'",
  "import { Icon } from '@pkg/ui'"),
 (ROOT + r'\core\src\hooks\useAction\common-actions\image-modal\index.tsx',
  "import { openImageModal } from '@pkg/deck/src/components/image-modal'",
  "import { openImageModal } from '@pkg/deck'"),
 (ROOT + r'\core\views\settings\index.tsx',
  "import Icon from '@pkg/ui/src/components/icon'",
  "import { Icon } from '@pkg/ui'"),
]
for p, old, new in rep_abs_pairs:
    s = io.open(p, encoding='utf-8').read()
    assert old in s, (p, old[:60])
    io.open(p, 'w', encoding='utf-8', newline='').write(s.replace(old, new, 1))
    print('switched', os.path.basename(p))
print('ALL DONE')
