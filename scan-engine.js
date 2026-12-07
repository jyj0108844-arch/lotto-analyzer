/* 로또 용지 QR 해석 (Node·브라우저 공용, 의존성 없음)
 * 용지 QR 주소 형식: ...?v=<회차 4자리><게임 1개 = 영문 1자 + 번호 12자리>... (뒤에 확인용 숫자가 붙을 수 있음)
 * 영문: q=자동, m=수동, s=반자동 */
(function (g) {
  'use strict';
  const KIND = { q: '자동', m: '수동', s: '반자동' };
  function parseLottoQR(text) {
    if (typeof text !== 'string') return null;
    const m = /[?&]v=(\d{4})((?:[a-zA-Z]\d{12})+)/.exec(text);
    if (!m) return null;
    const round = parseInt(m[1], 10);
    const games = m[2].match(/[a-zA-Z]\d{12}/g).slice(0, 5).map(s => {
      const nums = []; for (let i = 1; i < 13; i += 2) nums.push(parseInt(s.slice(i, i + 2), 10));
      const sorted = nums.slice().sort((a, b) => a - b);
      const ok = new Set(nums).size === 6 && nums.every(n => n >= 1 && n <= 45);
      return { kind: KIND[s[0].toLowerCase()] || '', nums: ok ? sorted : nums, valid: ok };
    });
    return { round, games };
  }
  /* 사용자가 고친 값 검증: [{round, games:[[6개]...]}] */
  function validateSheet(round, games, maxRound) {
    if (!Number.isInteger(round) || round < 1 || round > maxRound) return `회차는 1~${maxRound} 사이여야 합니다`;
    if (!games.length) return '게임이 하나도 없습니다';
    for (const [i, a] of games.entries()) {
      const L = String.fromCharCode(65 + i);
      if (a.length !== 6 || a.some(n => !Number.isInteger(n))) return `${L} 게임: 번호 6개를 모두 입력하세요`;
      if (a.some(n => n < 1 || n > 45)) return `${L} 게임: 번호는 1~45 사이여야 합니다`;
      if (new Set(a).size !== 6) return `${L} 게임: 중복된 번호가 있습니다`;
    }
    return '';
  }
  g.LottoScan = { parseLottoQR, validateSheet };
})(typeof window !== 'undefined' ? window : globalThis);
