const platformHTTPSHostsEndpoint = '/api/platform/git-https-hosts';

function platformHTTPSHostTrustHTML() {
  return `
    <section class="platform-admin-main-card" id="platformHTTPSHostTrustCard">
      <div class="platform-admin-head">
        <div class="platform-admin-head-meta">
          <h2>${lfT("Ủy quyền máy chủ Git HTTPS", 'Git HTTPS host authorization')}</h2>
          <p>${lfT("Cho phép nền tảng truy cập vào phiên bản Git tự xây dựng để xác minh token và theo dõi các yêu cầu hợp nhất.", 'Authorize access to self-hosted Git instances for token verification and merge request tracking.')}</p>
        </div>
        <button type="button" class="button primary" data-https-host-add>${lfT("Thêm máy chủ HTTPS", 'Add HTTPS host')}</button>
      </div>
      <form class="platform-shared-key-form platform-https-host-form" autocomplete="off" hidden>
        <label class="platform-field">
          <span>${lfT("Máy chủ HTTPS", 'HTTPS host')}</span>
          <input name="host" placeholder="gitlab.example.org:8443" maxlength="260" required spellcheck="false">
          <small class="platform-field-hint">${lfT(
            "Điền tên miền hoặc IPv6. Cổng mặc định là 443 và cổng IPv6 là [fd00::2]:8443. Vui lòng điền tên miền cho máy chủ IPv4 và điền IPv4 vào phần \"Chỉnh sửa địa chỉ thủ công\".",
            'Enter a hostname or IPv6 address. Port 443 is the default. Use [fd00::2]:8443 for IPv6 with a port. For an IPv4 server, enter its hostname and put the IP under Edit addresses manually.',
          )}</small>
        </label>
        <label class="platform-field">
          <span>${lfT("Nền tảng lưu trữ", 'Git provider')}</span>
          <select name="platform">
            ${GIT_HTTP_PLATFORMS.map(([value, label]) => `<option value="${value}">${escapeHTML(label)}</option>`).join('')}
          </select>
        </label>
        <div class="platform-shared-key-actions">
          <button type="button" class="button ghost" data-https-host-cancel>${lfT("Hủy", 'Cancel')}</button>
          <button type="submit" class="button primary">${lfT("Phân tích và xác minh địa chỉ", 'Resolve and review addresses')}</button>
        </div>
        <details class="platform-host-manual">
          <summary>${lfT("Chỉnh sửa địa chỉ thủ công", 'Edit addresses manually')}</summary>
          <label class="platform-field">
            <span>${lfT("Địa chỉ IP được phép kết nối", 'Approved IP addresses')}</span>
            <textarea name="addresses" rows="4" maxlength="8192" spellcheck="false"></textarea>
            <small class="platform-field-hint">${lfT("Điền một địa chỉ IPv4 hoặc IPv6 trên mỗi dòng.", 'Enter one IPv4 or IPv6 address per line.')}</small>
          </label>
          <button type="submit" class="button ghost" data-https-host-manual>${lfT("Kiểm tra địa chỉ đã điền", 'Review entered addresses')}</button>
        </details>
      </form>
      <div class="platform-admin-list" data-https-host-list aria-live="polite"></div>
    </section>`;
}

async function loadPlatformHTTPSHosts(host) {
  const card = host.querySelector('#platformHTTPSHostTrustCard');
  if (!card) return;
  const form = card.querySelector('form');
  const add = card.querySelector('[data-https-host-add]');
  const list = card.querySelector('[data-https-host-list]');
  const hostField = form.elements.namedItem('host');
  const platformField = form.elements.namedItem('platform');
  const addressesField = form.elements.namedItem('addresses');
  const manualDetails = form.querySelector('details');
  const submitButtons = [...form.querySelectorAll('button[type="submit"]')];
  let entries = [];
  let editing = null;
  let busy = false;

  function showForm(entry) {
    editing = entry;
    hostField.value = entry?.host || '';
    hostField.readOnly = !!entry;
    platformField.value = entry?.platform || 'gitlab';
    addressesField.value = entry?.addresses.join('\n') || '';
    manualDetails.open = !!entry;
    form.hidden = false;
    add.hidden = true;
    (entry ? addressesField : hostField).focus();
  }

  function hideForm() {
    editing = null;
    form.hidden = true;
    add.hidden = false;
    add.focus();
  }

  function render() {
    list.innerHTML = entries.length ? entries.map((entry, index) => `
      <div class="platform-admin-row" data-git-host-entry>
        <div class="platform-admin-info platform-ssh-host-info" data-i18n-skip>
          <strong>${escapeHTML(entry.host)}</strong>
          ${entry.addresses.map(address => `<code>${escapeHTML(address)}</code>`).join('')}
        </div>
        <div class="platform-admin-actions">
          <button type="button" class="button ghost small" data-https-host-edit="${index}">${lfT("Ủy quyền cập nhật", 'Update authorization')}</button>
          <button type="button" class="button ghost small danger" data-https-host-remove="${index}">${lfT("Thu hồi ủy quyền", 'Revoke')}</button>
        </div>
      </div>`).join('') : `<p class="prop-hint">${lfT("Máy chủ Git HTTPS chưa được cấp phép.", 'No Git HTTPS hosts are authorized.')}</p>`;
    setPlatformTabCount(host, 'gitHostTrust', host.querySelectorAll('[data-git-host-entry]').length);
  }

  async function refresh() {
    const items = await api(platformHTTPSHostsEndpoint, {silent:true});
    entries = Array.isArray(items) ? items : [];
    render();
  }

  async function change(action) {
    busy = true;
    submitButtons.forEach(button => { button.disabled = true; });
    try {
      await action();
    } catch (error) {
      toast(error.message, 'err');
      if (error.code === 'https_host_trust_changed') {
        hideForm();
        try {
          await refresh();
        } catch (refreshError) {
          toast(refreshError.message, 'err');
        }
      }
    } finally {
      submitButtons.forEach(button => { button.disabled = false; });
      busy = false;
    }
  }

  add.onclick = () => { if (!busy) showForm(null); };
  form.querySelector('[data-https-host-cancel]').onclick = () => { if (!busy) hideForm(); };
  form.onsubmit = event => {
    event.preventDefault();
    if (busy) return;
    const previous = editing;
    const input = { host:hostField.value.trim(), platform:platformField.value };
    if (event.submitter?.hasAttribute('data-https-host-manual')) {
      input.addresses = addressesField.value.split(/\s+/).filter(Boolean);
    }
    return change(async () => {
      const preview = await api(`${platformHTTPSHostsEndpoint}/preview`, {method:'POST', body:JSON.stringify(input)});
      if (!card.isConnected) return;
      const review = [preview.host, preview.addresses.join('\n')];
      if (previous) {
        const added = preview.addresses.filter(address => !previous.addresses.includes(address));
        const removed = previous.addresses.filter(address => !preview.addresses.includes(address));
        if (added.length) review.push([lfT("Thêm địa chỉ mới", 'Added addresses'), ...added].join('\n'));
        if (removed.length) review.push([lfT("Xóa địa chỉ", 'Removed addresses'), ...removed].join('\n'));
      }
      review.push(lfT("Xác minh rằng địa chỉ trên thuộc về phiên bản Git này. Nền tảng chỉ kết nối các địa chỉ được xác nhận.", 'Verify that these addresses belong to the Git instance. The platform will connect only to approved addresses.'));
      const confirmed = await afConfirm({
        title:lfT("Xác nhận ủy quyền máy chủ Git HTTPS", 'Confirm Git HTTPS host authorization'),
        message:review.join('\n\n'),
        confirmText:lfT("Xác nhận ủy quyền", 'Authorize host'),
      });
      if (!confirmed || !card.isConnected) return;
      const endpoint = previous ? `${platformHTTPSHostsEndpoint}/${encodeURIComponent(previous.host)}` : platformHTTPSHostsEndpoint;
      const headers = previous ? {'Content-Type':'application/json', 'If-Match':JSON.stringify(previous.revision)} : undefined;
      const entry = await api(endpoint, {
        method:previous ? 'PUT' : 'POST', headers,
        body:JSON.stringify({host:preview.host, platform:preview.platform, addresses:preview.addresses}),
      });
      entries = [...entries.filter(item => item.host !== entry.host), entry].sort((a, b) => a.host.localeCompare(b.host));
      hideForm();
      render();
      toast(lfT("Đã lưu ủy quyền máy chủ HTTPS", 'HTTPS host authorization saved'), 'ok');
    });
  };
  list.onclick = event => {
    const button = event.target.closest('button');
    if (!button || busy) return;
    const {httpsHostEdit, httpsHostRemove} = button.dataset;
    if (httpsHostEdit !== undefined) return showForm(entries[Number(httpsHostEdit)]);
    if (httpsHostRemove === undefined) return;
    const entry = entries[Number(httpsHostRemove)];
    return change(async () => {
      if (!await afConfirm({
        title:lfT("Thu hồi ủy quyền máy chủ HTTPS", 'Revoke HTTPS host authorization'),
        message:entry.host,
        confirmText:lfT("Thu hồi ủy quyền", 'Revoke'),
      }) || !card.isConnected) return;
      await api(`${platformHTTPSHostsEndpoint}/${encodeURIComponent(entry.host)}`, {
        method:'DELETE',
        headers:{'If-Match':JSON.stringify(entry.revision)},
      });
      entries = entries.filter(item => item.host !== entry.host);
      render();
      toast(lfT("Ủy quyền máy chủ HTTPS bị thu hồi", 'HTTPS host authorization revoked'), 'ok');
    });
  };
  try {
    await refresh();
  } catch (error) {
    toast(error.message, 'err');
  }
}

function platformHTTPHostTrustHTML() {
  return `
    <section class="platform-admin-main-card" id="platformHTTPHostTrustCard">
      <div class="platform-admin-head">
        <div class="platform-admin-head-meta">
          <h2>${lfT("Cấp quyền máy chủ Git HTTP", 'Git HTTP host authorization')}</h2>
          <p>${lfT("HTTP truyền token Git ở dạng văn bản thuần.", 'HTTP sends Git tokens in cleartext.')}</p>
        </div>
        <button type="button" class="button primary" data-http-host-add>${lfT("Thêm máy chủ HTTP", 'Add HTTP host')}</button>
      </div>
      <form class="platform-shared-key-form" autocomplete="off" hidden>
        <label class="platform-field">
          <span>${lfT("Địa chỉ phiên bản HTTP", 'HTTP instance address')}</span>
          <input name="host" placeholder="http://git.example.org:8080" maxlength="267" required spellcheck="false">
          <small class="platform-field-hint">${lfT("Nhập tên miền hoặc IP, có thể kèm cổng. Với IPv6 kèm cổng, dùng dạng [fd00::2]:8080.", 'Enter a hostname or IP with an optional port. Use [fd00::2]:8080 for IPv6 with a port.')}</small>
        </label>
        <div class="platform-shared-key-actions">
          <button type="button" class="button ghost" data-http-host-cancel>${lfT("Hủy", 'Cancel')}</button>
          <button type="submit" class="button primary">${lfT("Cấp quyền", 'Authorize')}</button>
        </div>
      </form>
      <div class="platform-admin-list" data-http-host-list aria-live="polite"></div>
    </section>`;
}

async function loadPlatformHTTPHosts(host) {
  const card = host.querySelector('#platformHTTPHostTrustCard');
  if (!card) return;
  const endpoint = '/api/platform/git-http-hosts';
  const form = card.querySelector('form');
  const hostField = form.elements.namedItem('host');
  const submit = form.querySelector('button[type="submit"]');
  const add = card.querySelector('[data-http-host-add]');
  const list = card.querySelector('[data-http-host-list]');
  add.disabled = true;
  let entries = [];
  let busy = false;

  function setFormOpen(open) {
    form.hidden = !open;
    add.hidden = open;
    if (!open) form.reset();
    (open ? hostField : add).focus();
  }

  function render() {
    list.innerHTML = entries.length ? entries.map((entry, index) => `
      <div class="platform-admin-row" data-git-host-entry>
        <div class="platform-admin-info" data-i18n-skip><strong>http://${escapeHTML(entry.host)}</strong></div>
        <div class="platform-admin-actions">
          <button type="button" class="button ghost small danger" data-http-host-revoke="${index}">${lfT("Thu hồi ủy quyền", 'Revoke')}</button>
        </div>
      </div>`).join('') : `<p class="prop-hint">${lfT("Chưa có máy chủ Git HTTP nào được cấp quyền.", 'No Git HTTP hosts are authorized.')}</p>`;
    setPlatformTabCount(host, 'gitHostTrust', host.querySelectorAll('[data-git-host-entry]').length);
  }

  async function refresh() {
    const items = await api(endpoint, {silent:true});
    entries = Array.isArray(items) ? items : [];
    render();
  }

  async function change(action) {
    if (busy) return;
    busy = submit.disabled = true;
    try {
      await action();
    } catch (error) {
      toast(error.message, 'err');
      if (error.code === 'http_host_trust_changed') {
        try {
          await refresh();
        } catch (refreshError) {
          toast(refreshError.message, 'err');
        }
      }
    } finally {
      busy = submit.disabled = false;
    }
  }

  add.onclick = () => { if (!busy) setFormOpen(true); };
  form.querySelector('[data-http-host-cancel]').onclick = () => { if (!busy) setFormOpen(false); };
  form.onsubmit = event => {
    event.preventDefault();
    return change(async () => {
      const entry = await api(endpoint, {method:'POST', body:JSON.stringify({host:hostField.value.trim()})});
      entries = [...entries.filter(item => item.host !== entry.host), entry].sort((a, b) => a.host.localeCompare(b.host));
      setFormOpen(false);
      render();
      toast(lfT("Đã cấp quyền máy chủ HTTP", 'HTTP host authorized'), 'ok');
    });
  };
  list.onclick = event => {
    const button = event.target.closest('[data-http-host-revoke]');
    if (!button) return;
    const entry = entries[Number(button.dataset.httpHostRevoke)];
    return change(async () => {
      if (!await afConfirm({
        title:lfT("Thu hồi quyền máy chủ HTTP", 'Revoke HTTP host authorization'),
        message:`http://${entry.host}`,
        confirmText:lfT("Thu hồi ủy quyền", 'Revoke'),
      }) || !card.isConnected) return;
      await api(`${endpoint}/${encodeURIComponent(entry.host)}`, {
        method:'DELETE',
        headers:{'If-Match':JSON.stringify(entry.revision)},
      });
      entries = entries.filter(item => item.host !== entry.host);
      render();
      toast(lfT("Đã thu hồi quyền máy chủ HTTP", 'HTTP host authorization revoked'), 'ok');
    });
  };
  try {
    await refresh();
  } catch (error) {
    toast(error.message, 'err');
  } finally {
    add.disabled = false;
  }
}
