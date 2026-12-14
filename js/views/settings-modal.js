/**
 * 設定・機種変更（セーブデータのダウンロード＆読み込み復元）モーダル
 */
export function openSettingsModal({ storage, sound, showToast }) {
  const existing = document.querySelector('.modal-backdrop');
  if (existing) existing.remove();

  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.innerHTML = `
    <div class="modal-card modal-card--scroll settings-modal" role="dialog" aria-modal="true" aria-labelledby="settings-title">
      <h2 class="modal-card__title" id="settings-title">⚙️ 設定・機種変更</h2>
      <p class="modal-card__sub">セーブデータをファイルに保存して、別のスマホやブラウザでそのまま引き継げます。</p>

      <div class="settings-box">
        <div class="settings-box__title">📥 1. 今のデータを保存する</div>
        <p class="settings-box__desc">鳥コレクション・なかよし度・家具・ポイント・スコアをまとめて1つのファイルに保存します。</p>
        <button type="button" class="btn btn--primary btn--full" id="btn-export-save">
          セーブデータをダウンロード
        </button>
      </div>

      <div class="settings-box">
        <div class="settings-box__title">📤 2. 保存したデータを読み込む</div>
        <p class="settings-box__desc">別の端末でダウンロードした <code>.json</code> ファイルを選ぶと、データが復活します（※今のデータは上書きされます）。</p>
        <input type="file" id="input-import-save" accept=".json,application/json" hidden />
        <button type="button" class="btn btn--secondary btn--full" id="btn-import-save">
          ファイルを選んで読み込む
        </button>
      </div>

      <details class="settings-details">
        <summary>LINE等でテキスト引き継ぎしたい場合</summary>
        <div class="settings-details__body">
          <button type="button" class="btn btn--secondary btn--full" id="btn-copy-save">
            📋 セーブデータをテキストコピー
          </button>
          <textarea class="settings-textarea" id="textarea-import-save" rows="3" placeholder="コピーしたセーブデータをここに貼り付け"></textarea>
          <button type="button" class="btn btn--secondary btn--full" id="btn-paste-import">
            テキストから復元する
          </button>
        </div>
      </details>

      <div class="modal-actions">
        <button type="button" class="btn btn--secondary btn--full" id="btn-close-settings">とじる</button>
      </div>
    </div>
  `;
  document.body.appendChild(backdrop);

  function applyImport(rawText) {
    const confirmed = window.confirm(
      '読み込んだセーブデータで現在のデータを上書きして復元します。よろしいですか？'
    );
    if (!confirmed) return;

    const result = storage.importBackupJson(rawText);
    if (!result.ok) {
      sound.playInvalid();
      showToast(result.error, 2600);
      return;
    }

    sound.playReward();
    showToast('セーブデータを復元しました！再読み込みします…', 1500);
    setTimeout(() => {
      window.location.hash = '#/';
      window.location.reload();
    }, 650);
  }

  backdrop.querySelector('#btn-export-save').addEventListener('click', () => {
    sound.playTap();
    const json = storage.exportBackupJson();
    const now = new Date();
    const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
      now.getDate()
    ).padStart(2, '0')}`;
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bird-garden-save-${stamp}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('セーブデータをダウンロードしました！', 2200);
  });

  const fileInput = backdrop.querySelector('#input-import-save');
  backdrop.querySelector('#btn-import-save').addEventListener('click', () => {
    sound.playTap();
    fileInput.value = '';
    fileInput.click();
  });

  fileInput.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      applyImport(String(reader.result || ''));
    };
    reader.onerror = () => {
      showToast('ファイルの読み込みに失敗しました');
    };
    reader.readAsText(file);
  });

  backdrop.querySelector('#btn-copy-save').addEventListener('click', async () => {
    sound.playTap();
    try {
      await navigator.clipboard.writeText(storage.exportBackupJson());
      showToast('セーブデータをコピーしました！', 2000);
    } catch {
      showToast('コピーできませんでした（ファイルDLをお試しください）');
    }
  });

  backdrop.querySelector('#btn-paste-import').addEventListener('click', () => {
    const text = backdrop.querySelector('#textarea-import-save').value.trim();
    if (!text) {
      showToast('テキストを貼り付けてください');
      return;
    }
    applyImport(text);
  });

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) backdrop.remove();
  });
  backdrop.querySelector('#btn-close-settings').addEventListener('click', () => {
    sound.playTap();
    backdrop.remove();
  });
}
