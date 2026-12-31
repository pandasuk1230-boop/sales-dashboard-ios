// 홈 화면 설치 안내와 오프라인 실행.
(() => {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  const app = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent), el = document.getElementById('inst');
  if (app || !ios) return;
  el.innerHTML = '<div class="in"><b>홈 화면에 넣으면 앱처럼 열립니다</b><ol><li>Safari의 공유 버튼(네모에서 위로 향한 화살표)을 누릅니다. 안 보이면 ⋯ 버튼 안에 있습니다.</li><li>‘홈 화면에 추가’를 누릅니다. ‘웹 앱으로 열기’가 보이면 켜 둡니다.</li><li>홈 화면의 아이콘으로 연 다음 엑셀을 올립니다.</li></ol><span>여기서 올린 데이터는 홈 화면 앱으로 옮겨지지 않습니다.</span></div>';
  el.hidden = false;
})();
