import { parseBackup, merge, sameData } from './core.js';

const PATH = 'fuellog.json';
const encode = s => btoa(Array.from(new TextEncoder().encode(s), b => String.fromCharCode(b)).join(''));
const decode = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, '')), c => c.charCodeAt(0)));

async function call(link, path, body) {
  let res;
  try {
    res = await fetch(`https://api.github.com/repos/${link.repo}${path}`, {
      method: body ? 'PUT' : 'GET', cache: 'no-store', signal: AbortSignal.timeout(20000), body: body && JSON.stringify(body),
      headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${link.token}` },
    });
  } catch { throw new Error('連不上 GitHub，恢復連線後會自動再試。'); }
  return res;
}
function check(res) {
  if (res.ok) return res.json().catch(() => { throw new Error('連線中斷，恢復連線後會自動再試。'); });
  throw new Error(res.status === 401 ? '金鑰無效或已過期，請重新設定。'
    : res.status === 403 || res.status === 404 ? '找不到儲存庫，或金鑰沒有這個儲存庫的 Contents 讀寫權限。'
      : `GitHub 回應錯誤（${res.status}），稍後會再試。`);
}

/** 和 GitHub 私人儲存庫同步。base 是上次同步的內容，用來分辨是哪一邊改的。回傳合併後的資料 */
export async function exchange(link, base, local) {
  if (!(await check(await call(link, ''))).private) throw new Error('這個儲存庫是公開的，為了保護你的紀錄，已停止同步。請改用私人儲存庫。');
  for (let i = 0; i < 3; i++) {
    const res = await call(link, `/contents/${PATH}`);
    const file = res.status === 404 ? null : await check(res);
    if (file && file.encoding !== 'base64') throw new Error('GitHub 上的紀錄檔太大，無法同步。');
    let remote = null;
    if (file) try { remote = parseBackup(decode(file.content)); } catch { throw new Error('GitHub 上的紀錄檔格式不正確，沒有覆蓋它。'); }
    const merged = remote ? merge(base, local, remote) : local;
    if (remote && sameData(merged, remote)) return merged;
    const put = await call(link, `/contents/${PATH}`, { message: '油跡同步', content: encode(JSON.stringify(merged, null, 2)), ...(file && { sha: file.sha }) });
    if (put.status === 409 || put.status === 422) continue; // 同時有別的裝置寫入，重新讀取再合併
    await check(put);
    return merged;
  }
  throw new Error('GitHub 忙碌中，稍後會再試。');
}
