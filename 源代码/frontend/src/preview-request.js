// Only the temporary LAN build uses the encrypted relay. Never downgrade on failure.
import nacl from 'tweetnacl'

const serverKey = import.meta.env.VITE_WX_PREVIEW_PUBLIC
let apiRoot = import.meta.env.VITE_API_BASE || '/api'
// #ifdef MP-WEIXIN
apiRoot = import.meta.env.VITE_API_BASE || 'http://127.0.0.1:8085/api'
// #endif
export { apiRoot }

export function connectionError(err) {
  if (/timeout|timed out/i.test(err?.errMsg || '')) return '连接超时，请检查网络后重试。'
  if (!serverKey) return '连不上食光服务，请检查本地后端后重试。'
  if (err?.preview === 429) return '预览请求较多，请稍后重试。'
  if (err?.preview === 413) return '照片太大，请裁剪后重试。'
  if (err?.preview === 409) return '请检查手机和电脑的时间是否同步，再重新发送。'
  if (err?.preview === 403) return '预览连接已失效，请在电脑上重新生成预览码。'
  if (err?.preview === 'unsupported') return '当前微信版本无法建立安全连接，请更新微信。'
  return '请确认手机与电脑连接同一 Wi-Fi，且电脑上的手机预览窗口仍在运行。'
}

const encode = bytes => wx.arrayBufferToBase64(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength))
const decode = value => new Uint8Array(wx.base64ToArrayBuffer(value))
function utf8(text) {
  if (typeof TextEncoder === 'function') return new TextEncoder().encode(text)
  const raw = unescape(encodeURIComponent(text))
  const bytes = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i)
  return bytes
}
function parse(bytes) {
  if (!bytes) throw new Error()
  if (typeof TextDecoder === 'function') return JSON.parse(new TextDecoder().decode(bytes))
  let raw = ''
  for (let i = 0; i < bytes.length; i += 4096) raw += String.fromCharCode(...bytes.subarray(i, i + 4096))
  return JSON.parse(decodeURIComponent(escape(raw)))
}

export function request(options) {
  if (!serverKey) return uni.request(options)
  const fail = () => options.fail({ errMsg: 'preview unavailable' })
  if (typeof wx.getRandomValues !== 'function') return options.fail({ preview: 'unsupported' })
  wx.getRandomValues({
    length: 56, fail,
    success({ randomValues }) {
      try {
        const bytes = new Uint8Array(randomValues)
        const pair = nacl.box.keyPair.fromSecretKey(bytes.slice(0, 32))
        const nonce = bytes.slice(32)
        const key = decode(serverKey)
        const { url, method, header, data, timeout } = options
        const root = apiRoot
        if (!url.startsWith(root + '/')) return fail()
        const payload = utf8(JSON.stringify({ path: url.slice(root.length), method, header, data, time: Date.now() }))
        uni.request({
          url: root + '/sealed', method: 'POST', timeout,
          data: { client: encode(pair.publicKey), nonce: encode(nonce), body: encode(nacl.box(payload, nonce, key, pair.secretKey)) },
          fail: options.fail,
          success(response) {
            if (response.statusCode !== 200) return options.fail({preview:response.statusCode})
            let result
            try {
              const reply = response.data
              result = parse(nacl.box.open(decode(reply.body), decode(reply.nonce), key, pair.secretKey))
            } catch { return fail() }
            options.success(result)
          }
        })
      } catch { fail() }
    }
  })
}
