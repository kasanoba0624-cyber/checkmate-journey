// 배경 11곳 (기획서 '배경 11곳' 표 순서). clock: 탁자 위 실물 체스 시계, view3d: 3D로 볼 수 있음
export const SCENES = [
  { id: 'coffee', name: '따뜻한 커피숍', sub: '흐린 오전 · 실내', clock: true, view3d: true },
  { id: 'hawaii', name: '하와이 고층 카페 창가', sub: '맑은 오후 → 노을', clock: true, view3d: true },
  { id: 'ferry', name: '여객선 선수 갑판', sub: '밤바다 · 달빛', clock: true, view3d: true },
  { id: 'rain', name: '폭우 속 대도시 소형 카페', sub: '비 오는 밤', clock: true, view3d: true },
  { id: 'iceland', name: '아이슬란드 오두막 벽난로 옆', sub: '눈 내리는 밤 · 오로라', clock: false, view3d: true },
  { id: 'camping', name: '캠핑장 텐트 옆', sub: '맑은 밤 · 모닥불', clock: false, view3d: true },
  { id: 'beach', name: '해변 캠핑카 옆', sub: '늦은 오후 바닷가', clock: false, view3d: true },
  { id: 'forest', name: '숲속 나무 그루터기', sub: '맑은 아침 · 새소리', clock: false, view3d: true },
  { id: 'mountain', name: '안개 낀 산속 전망대', sub: '이른 아침 구름바다', clock: false, view3d: true },
  { id: 'paris', name: '파리 건물 발코니', sub: '해 질 녘 → 야경', clock: false, view3d: true },
  { id: 'train', name: '달리는 기차 비즈니스석', sub: '비 오는 낮 · 폰으로 두는 체스', clock: false, view3d: true, phone: true },
];
