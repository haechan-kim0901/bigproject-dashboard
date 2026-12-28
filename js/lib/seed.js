export const FIELDS = ['데이터 수집 및 분석', '제안전략 수립', '시각화·인프라', '제안서 작성/PPT 디자인', '기타']
export const FINAL_FIELDS = ['최종산출물', '발표회 준비']

export const STAGES = [
  ['review', '과제 심의'],
  ['feasibility', '타당성 검토'],
  ['quality', '품질 평가'],
  ['complete', '과제 완료'],
].map(([key, title], index) => ({ key, title, sort: index + 1, review_status: 'before' }))

const SCRUM = 'Weekly Scrum'

// 주차, 단계, 시작, 종료(마감일), 마감 시각, 산출물
const SCHEDULE = [
  [1, 'review', '2026-12-28', '2026-12-31', '17:00', [SCRUM, '조별 과제 정의서', '데이터 정의서']],
  [2, 'review', '2027-01-04', '2027-01-08', null, [SCRUM, '조별 과제 정의서', '데이터 정의서']],
  [3, 'feasibility', '2027-01-11', '2027-01-15', null, [SCRUM]],
  [4, 'feasibility', '2027-01-18', '2027-01-22', null, [SCRUM]],
  [5, 'feasibility', '2027-01-25', '2027-01-29', null, [SCRUM, '환경분석서', '전략 수립서', '목표 시스템', '서비스 흐름도', '인프라 구성도', '프로토타입']],
  [6, 'quality', '2027-02-01', '2027-02-05', null, [SCRUM]],
  [7, 'quality', '2027-02-10', '2027-02-12', null, [SCRUM, 'PPT 최종본', '1페이지 안내 최종본']],
  [8, 'complete', '2027-02-15', '2027-02-19', null, [SCRUM, '최종 조별 과제 정의서', '발표 PPT(PDF 포함)', '1PAGE 설명서', '결과물 영상(10분 내외)', '숏 영상(1분 내외)', '썸네일(680×680)', '개발 코드']],
]

const OPTIONAL = new Set(['1:데이터 정의서'])

// 다시 만들어도 같은 id가 나오도록 주차와 순서로 만든다.
const seedId = (group, weekNo, index) =>
  `00000000-0000-4000-8000-${group}${String(weekNo).padStart(3, '0')}${String(index).padStart(8, '0')}`

export const WEEKS = SCHEDULE.map(([no, stage_key, start_date, end_date, due_time]) => ({
  no, stage_key, start_date, end_date, due_date: end_date, due_time, submitted: false, coaching_note: '',
}))

export const DELIVERABLES = SCHEDULE.flatMap(([weekNo, , , , , titles]) =>
  titles.map((title, index) => ({
    id: seedId('1', weekNo, index + 1),
    week_no: weekNo,
    title,
    optional: OPTIONAL.has(`${weekNo}:${title}`),
    done: false,
    sort: index + 1,
  })))

const LAST_WEEK = 8

export const SCRUM_ENTRIES = WEEKS.flatMap(({ no }) =>
  (no === LAST_WEEK ? FINAL_FIELDS : FIELDS).map((field, index) => ({
    id: seedId('2', no, index + 1), week_no: no, field, done_text: '', next_text: '', issue_text: '',
  })))
