"use client";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <html lang="zh-CN"><body><main className="system-page"><span className="system-mark">!</span><h1>显微日记遇到未恢复错误</h1><p>请重新加载。开发数据仍保存在当前浏览器中。</p><button className="button primary" type="button" onClick={reset}>重新加载</button></main></body></html>;
}
