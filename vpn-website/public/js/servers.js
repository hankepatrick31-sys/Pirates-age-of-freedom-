'use strict';
(function () {
  var input = document.getElementById('server-filter');
  var rows = document.querySelectorAll('#server-table tbody tr');
  if (!input) return;
  input.addEventListener('input', function () {
    var q = input.value.trim().toLowerCase();
    rows.forEach(function (r) { r.hidden = q && r.textContent.toLowerCase().indexOf(q) === -1; });
  });
})();
