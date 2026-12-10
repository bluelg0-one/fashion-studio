import { useState } from 'react'
import AutoStudio from './components/AutoStudio.jsx'

// [원본 보정] [모델컷] [상세페이지] 3개 탭. 한 AutoStudio가 상태를 들고 있어 탭을 옮겨도 작업 중인 내용이 그대로입니다.
const TABS = [{ id: 'retouch', label: '원본 보정' }, { id: 'modelcut', label: '모델컷' }, { id: 'page', label: '상세페이지' }]

export default function App() {
  const [tab, setTab] = useState(TABS[0].id)
  return (
    <>
      <nav aria-label="작업 단계" style={{ position: 'sticky', top: 0, zIndex: 50, background: '#fff', borderBottom: '1px solid #e5e5e5' }}>
        <div role="tablist" style={{ maxWidth: 1400, margin: '0 auto', padding: '0 32px', display: 'flex', gap: 4 }}>
          {TABS.map(t => (
            <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}
              style={{ padding: '14px 18px', border: 'none', background: 'none', fontSize: 14, fontWeight: tab === t.id ? 700 : 500, color: tab === t.id ? '#1a1a2e' : '#666', borderBottom: `3px solid ${tab === t.id ? '#1a1a2e' : 'transparent'}` }}>
              {t.label}
            </button>
          ))}
        </div>
      </nav>
      <main style={{ padding: '24px 32px', maxWidth: 1400, margin: '0 auto' }}>
        <AutoStudio view={tab} />
      </main>
    </>
  )
}
