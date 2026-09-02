from pathlib import Path
import json

ROOT=Path('.')

# 1) Register mini-program web-view bridge page.
app_path=ROOT/'miniprogram/app.json'
app=json.loads(app_path.read_text())
page='pages/microscopy-import/microscopy-import'
if page not in app['pages']:
    idx=app['pages'].index('pages/add/add')+1 if 'pages/add/add' in app['pages'] else len(app['pages'])
    app['pages'].insert(idx,page)
app_path.write_text(json.dumps(app,ensure_ascii=False,indent=2)+'\n')

# 2) Update Add page: desktop -> embedded web-view bridge; mobile -> system album.
add_path=ROOT/'miniprogram/pages/add/add.js'
text=add_path.read_text()
if "const DESKTOP_IMPORT_PENDING_KEY='cell_diary_desktop_import_pending_v1'" not in text:
    anchor="const reminders=require('../../utils/reminders')\n"
    text=text.replace(anchor,anchor+"const DESKTOP_IMPORT_PENDING_KEY='cell_diary_desktop_import_pending_v1'\n",1)

if 'consumeDesktopImportPending(){' not in text:
    anchor='  onInput(e){\n'
    insert="""  onShow(){this.consumeDesktopImportPending()},
  consumeDesktopImportPending(){
    let pending=null
    try{pending=wx.getStorageSync(DESKTOP_IMPORT_PENDING_KEY)}catch(err){}
    if(!pending||!Array.isArray(pending.items))return
    try{wx.removeStorageSync(DESKTOP_IMPORT_PENDING_KEY)}catch(err){}
    if(Date.now()-Number(pending.createdAt||0)>10*60*1000)return
    this.applyDesktopBridgeItems(pending.items)
  },
  applyDesktopBridgeItems(items){
    const images=[...this.data.form.images],tiffFiles=[...(this.data.form.tiffFiles||[])]
    for(const item of (items||[])){
      if(images.length>=4)break
      if(!item||!item.previewPath)continue
      images.push(item.previewPath)
      if(item.isTiff){
        tiffFiles.push({
          id:`tiff_web_${Date.now()}_${Math.random().toString(36).slice(2,7)}`,
          name:item.name||'microscopy.tiff',size:Number(item.size||0),originalPath:'',previewPath:item.previewPath,
          width:Number(item.width||0),height:Number(item.height||0),pageCount:Number(item.pageCount||1),
          bitsPerSample:item.bitsPerSample||'未知',compression:Number(item.compression||0),
          compressionText:item.compressionText||'未知',samplesPerPixel:Number(item.samplesPerPixel||1),
          desktopOriginal:true,originalLocation:'computer',source:'embedded-web-import'
        })
      }
    }
    this.setData({'form.images':images.slice(0,4),'form.tiffFiles':tiffFiles})
    if(items&&items.length)wx.showToast({title:'图片已添加',icon:'success'})
  },
"""
    if anchor not in text: raise SystemExit('add onInput anchor missing')
    text=text.replace(anchor,insert+anchor,1)

start=text.index('  chooseImage(){')
end=text.index('  async handlePickedImageFiles(res){',start)
new_block="""  chooseImage(){
    const remain=4-this.data.form.images.length
    if(remain<=0)return
    if(this.isDesktopClient()){this.openDesktopImportBridge(remain);return}
    this.chooseCameraAlbum()
  },
  chooseCameraAlbum(){
    const remain=4-this.data.form.images.length
    if(remain<=0)return
    wx.chooseMedia({count:remain,mediaType:['image'],sourceType:['album'],sizeType:['original','compressed'],success:async res=>{
      const current=[...this.data.form.images]
      for(const file of res.tempFiles){try{current.push(await this.saveFile(file.tempFilePath))}catch(err){current.push(file.tempFilePath)}}
      this.setData({'form.images':current.slice(0,4)})
    }})
  },
  openDesktopImportBridge(remain){
    const count=Math.max(1,Math.min(4,Number(remain||1)))
    wx.navigateTo({url:`/pages/microscopy-import/microscopy-import?max=${count}`})
  },
"""
text=text[:start]+new_block+text[end:]
add_path.write_text(text)

wxml_path=ROOT/'miniprogram/pages/add/add.wxml'
wxml=wxml_path.read_text()
wxml=wxml.replace('最多 4 张 · 手机直接从系统相册选择；电脑直接从本地文件夹选择常见图片格式。TIFF 会保留原文件，并自动生成 PNG 预览用于时间线、分享和求助。','最多 4 张 · 手机直接从系统相册选择；电脑通过内嵌导入页直接选择本地图片或 TIFF。TIFF 原文件仍保留在电脑原文件夹，小程序保存 PNG 预览用于时间线、分享和求助。')
wxml=wxml.replace('原始 TIFF 仅保存在本机；自动预览为 8-bit 显示图，不替代科研原始数据。多页文件当前预览第 1 页。','原始 TIFF 不自动上传：手机导入时保存在本机；电脑导入时原文件继续留在电脑原文件夹。自动预览为 8-bit 显示图，不替代科研原始数据。多页文件当前预览第 1 页。')
wxml_path.write_text(wxml)

# 3) Mini-program web-view bridge page. It writes returned base64 previews into USER_DATA_PATH synchronously,
#    then leaves only small path metadata for the parent page to consume onShow.
bridge_dir=ROOT/'miniprogram/pages/microscopy-import'
bridge_dir.mkdir(parents=True,exist_ok=True)
(bridge_dir/'microscopy-import.json').write_text(json.dumps({'navigationBarTitleText':'电脑导入显微图片'},ensure_ascii=False,indent=2)+'\n')
(bridge_dir/'microscopy-import.wxml').write_text('<web-view src="{{src}}" bindmessage="onMessage" binderror="onWebError"></web-view>\n')
(bridge_dir/'microscopy-import.wxss').write_text('page{background:#f7faf8;}\n')
(bridge_dir/'microscopy-import.js').write_text("""const WEB_IMPORT_URL='https://cell-diary.vercel.app/microscopy-import'
const PENDING_KEY='cell_diary_desktop_import_pending_v1'

function safeCount(value){const n=Number(value||1);return Math.max(1,Math.min(4,Number.isFinite(n)?n:1))}
function cleanName(value){return String(value||'image').replace(/[^a-zA-Z0-9._-]+/g,'_').slice(-80)}
function dataUrlBase64(value){const text=String(value||'');const i=text.indexOf(',');return i>=0?text.slice(i+1):''}

Page({
  data:{src:''},
  onLoad(options){this.setData({src:`${WEB_IMPORT_URL}?max=${safeCount(options&&options.max)}`})},
  onMessage(e){
    const list=e&&e.detail&&Array.isArray(e.detail.data)?e.detail.data:[]
    const payload=[...list].reverse().find(x=>x&&x.type==='microscopy-import-v1')
    if(!payload||!Array.isArray(payload.items))return
    const fs=wx.getFileSystemManager(),saved=[]
    for(let i=0;i<payload.items.length;i++){
      const item=payload.items[i]||{},base64=dataUrlBase64(item.previewDataUrl)
      if(!base64)continue
      const filePath=`${wx.env.USER_DATA_PATH}/microscopy_web_${Date.now()}_${i}_${cleanName(item.name)}.png`
      try{
        fs.writeFileSync(filePath,base64,'base64')
        saved.push(Object.assign({},item,{previewPath:filePath,previewDataUrl:undefined}))
      }catch(err){console.error('[microscopy-import] write preview failed',err)}
    }
    if(saved.length){
      try{wx.setStorageSync(PENDING_KEY,{createdAt:Date.now(),items:saved})}catch(err){console.error('[microscopy-import] cache result failed',err)}
    }
  },
  onWebError(e){console.error('[microscopy-import] web-view error',e)}
})
""")

# 4) Web helper + tests.
lib=ROOT/'web/src/lib/microscopy-import.ts'
lib.write_text("""export const MAX_IMPORT_BYTES = 80 * 1024 * 1024;
export const MAX_IMPORT_PIXELS = 25 * 1024 * 1024;
export const MAX_PREVIEW_EDGE = 1600;

export function isTiffName(name: string) {
  return /\\.(tif|tiff)$/i.test(name || "");
}

export function isCommonImageName(name: string) {
  return /\\.(jpe?g|png|gif|webp|bmp|svg|ico|tif|tiff)$/i.test(name || "");
}

export function fitWithin(width: number, height: number, maxEdge = MAX_PREVIEW_EDGE) {
  const edge = Math.max(width, height);
  if (!width || !height || edge <= maxEdge) return { width, height, scale: 1 };
  const scale = maxEdge / edge;
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)), scale };
}

export function compressionText(value: number) {
  const names: Record<number,string> = {1:"未压缩",2:"CCITT RLE",3:"CCITT Group 3",4:"CCITT Group 4",5:"LZW",6:"JPEG (old)",7:"JPEG",8:"Deflate",32773:"PackBits",32946:"Deflate"};
  return names[Number(value)] ?? `Compression ${value || "未知"}`;
}
""")
(ROOT/'web/src/lib/microscopy-import.test.ts').write_text("""import { describe, expect, it } from "vitest";
import { fitWithin, isCommonImageName, isTiffName } from "./microscopy-import";

describe("microscopy import helpers", () => {
  it("recognizes TIFF and common images", () => {
    expect(isTiffName("sample.TIFF")).toBe(true);
    expect(isCommonImageName("cells.webp")).toBe(true);
    expect(isCommonImageName("cells.nd2")).toBe(false);
  });
  it("fits large images without distortion", () => {
    expect(fitWithin(3200,1600,1600)).toEqual({width:1600,height:800,scale:0.5});
  });
});
""")

types=ROOT/'web/src/types';types.mkdir(parents=True,exist_ok=True)
(types/'utif.d.ts').write_text("""declare module "utif" {
  export interface Ifd { [key: string]: unknown; width?: number; height?: number; }
  export function decode(buffer: ArrayBuffer): Ifd[];
  export function decodeImage(buffer: ArrayBuffer, ifd: Ifd): void;
  export function toRGBA8(ifd: Ifd): Uint8Array;
}
""")

# 5) Public embedded import page. No upload/network: files stay on the PC; only generated previews cross the web-view bridge.
webdir=ROOT/'web/src/app/microscopy-import';webdir.mkdir(parents=True,exist_ok=True)
(webdir/'page.module.css').write_text(""".page{min-height:100vh;background:#f5f8f6;color:#17372a;padding:28px;font-family:Arial,"PingFang SC",sans-serif}.card{max-width:760px;margin:0 auto;background:#fff;border:1px solid #dde8e1;border-radius:20px;padding:28px;box-shadow:0 16px 40px rgba(27,63,48,.08)}.eyebrow{font-size:12px;letter-spacing:.12em;color:#5d786c}.title{font-size:28px;font-weight:700;margin:8px 0}.muted{color:#70847b;line-height:1.7}.picker{display:block;margin:24px 0;border:2px dashed #a9c1b5;border-radius:16px;padding:28px;text-align:center;cursor:pointer;background:#f8fbf9}.picker input{display:none}.button{display:inline-block;background:#245c45;color:#fff;border-radius:999px;padding:11px 20px;font-weight:600}.list{display:grid;gap:10px;margin:18px 0}.item{padding:12px 14px;border-radius:12px;background:#f4f8f5}.error{color:#a33b43;margin-top:10px;white-space:pre-wrap}.success{color:#245c45;margin-top:10px}.hint{font-size:13px;color:#70847b;margin-top:20px;line-height:1.7}@media(max-width:640px){.page{padding:14px}.card{padding:20px;border-radius:16px}.title{font-size:23px}}\n""")
(webdir/'page.tsx').write_text(r'''"use client";

import Script from "next/script";
import { ChangeEvent, useEffect, useMemo, useState } from "react";
import * as UTIF from "utif";
import styles from "./page.module.css";
import { MAX_IMPORT_BYTES, MAX_IMPORT_PIXELS, MAX_PREVIEW_EDGE, compressionText, fitWithin, isCommonImageName, isTiffName } from "@/lib/microscopy-import";

type MiniProgramBridge = { postMessage(args:{data:unknown}):void; navigateBack(args?:Record<string,never>):void };
declare global { interface Window { wx?: { miniProgram?: MiniProgramBridge }; } }

type ImportItem = {
  name:string; size:number; mime:string; isTiff:boolean; previewDataUrl:string;
  width:number; height:number; pageCount?:number; bitsPerSample?:string; compression?:number;
  compressionText?:string; samplesPerPixel?:number;
};

function firstTag(ifd:Record<string,unknown>, tag:string, fallback:number){const v=ifd[tag];return Array.isArray(v)&&v.length?Number(v[0]):fallback}
function bitsText(ifd:Record<string,unknown>){const v=ifd.t258;return Array.isArray(v)&&v.length?v.join("/"):"未知"}
function canvasDataUrl(canvas:HTMLCanvasElement){
  let out=canvas.toDataURL("image/png");
  if(out.length<=7_500_000)return out;
  const smaller=document.createElement("canvas"),factor=Math.min(1,1024/Math.max(canvas.width,canvas.height));
  smaller.width=Math.max(1,Math.round(canvas.width*factor));smaller.height=Math.max(1,Math.round(canvas.height*factor));
  smaller.getContext("2d")!.drawImage(canvas,0,0,smaller.width,smaller.height);
  out=smaller.toDataURL("image/png");
  return out;
}
async function regularPreview(file:File):Promise<ImportItem>{
  const bitmap=await createImageBitmap(file);const fit=fitWithin(bitmap.width,bitmap.height);
  if(bitmap.width*bitmap.height>MAX_IMPORT_PIXELS){bitmap.close();throw new Error("图片像素过大（当前上限约 2500 万像素）");}
  const canvas=document.createElement("canvas");canvas.width=fit.width;canvas.height=fit.height;
  canvas.getContext("2d")!.drawImage(bitmap,0,0,fit.width,fit.height);bitmap.close();
  return {name:file.name,size:file.size,mime:file.type||"image/*",isTiff:false,previewDataUrl:canvasDataUrl(canvas),width:fit.width,height:fit.height};
}
async function tiffPreview(file:File):Promise<ImportItem>{
  const buffer=await file.arrayBuffer();const ifds=UTIF.decode(buffer);if(!ifds.length)throw new Error("没有识别到可显示的 TIFF 图像");
  const ifd=ifds[0] as Record<string,unknown>;const rawWidth=firstTag(ifd,"t256",0),rawHeight=firstTag(ifd,"t257",0);
  if(!rawWidth||!rawHeight)throw new Error("TIFF 尺寸信息无效");if(rawWidth*rawHeight>MAX_IMPORT_PIXELS)throw new Error("TIFF 像素过大（当前上限约 2500 万像素）");
  UTIF.decodeImage(buffer,ifds[0]);const rgba=UTIF.toRGBA8(ifds[0]);const width=Number((ifds[0] as {width?:number}).width||rawWidth),height=Number((ifds[0] as {height?:number}).height||rawHeight);
  const source=document.createElement("canvas");source.width=width;source.height=height;source.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(rgba),width,height),0,0);
  const fit=fitWithin(width,height,MAX_PREVIEW_EDGE),canvas=document.createElement("canvas");canvas.width=fit.width;canvas.height=fit.height;canvas.getContext("2d")!.drawImage(source,0,0,fit.width,fit.height);
  const compression=firstTag(ifd,"t259",0);
  return {name:file.name,size:file.size,mime:file.type||"image/tiff",isTiff:true,previewDataUrl:canvasDataUrl(canvas),width,height,pageCount:ifds.length,bitsPerSample:bitsText(ifd),compression,compressionText:compressionText(compression),samplesPerPixel:firstTag(ifd,"t277",1)};
}

export default function MicroscopyImportPage(){
  const [items,setItems]=useState<ImportItem[]>([]);const [busy,setBusy]=useState(false);const [error,setError]=useState("");const [ready,setReady]=useState(false);
  const max=useMemo(()=>{if(typeof window==="undefined")return 4;const n=Number(new URLSearchParams(window.location.search).get("max")||4);return Math.max(1,Math.min(4,Number.isFinite(n)?n:4));},[]);
  useEffect(()=>{if(window.wx?.miniProgram)setReady(true)},[]);
  async function onFiles(e:ChangeEvent<HTMLInputElement>){
    setError("");const files=Array.from(e.target.files||[]).slice(0,max);if(!files.length)return;setBusy(true);
    const next:ImportItem[]=[],failures:string[]=[];
    for(const file of files){
      try{
        if(file.size>MAX_IMPORT_BYTES)throw new Error("文件超过 80 MB");
        if(!isCommonImageName(file.name)&&!file.type.startsWith("image/"))throw new Error("暂不识别这种图片格式");
        next.push(isTiffName(file.name)?await tiffPreview(file):await regularPreview(file));
      }catch(err){failures.push(`${file.name}：${err instanceof Error?err.message:"无法生成预览"}`)}
    }
    setItems(next);setError(failures.join("\n"));setBusy(false);e.target.value="";
  }
  function returnToMini(){
    const bridge=window.wx?.miniProgram;if(!bridge){setError("当前页面没有检测到微信小程序环境，请从显微日记电脑端打开。");return;}
    if(!items.length){setError("请先选择至少一张图片。");return;}
    bridge.postMessage({data:{type:"microscopy-import-v1",items}});setReady(true);
    setTimeout(()=>bridge.navigateBack(),350);
  }
  return <main className={styles.page}>
    <Script src="https://res.wx.qq.com/open/js/jweixin-1.6.0.js" strategy="afterInteractive" onLoad={()=>setReady(!!window.wx?.miniProgram)}/>
    <section className={styles.card}>
      <div className={styles.eyebrow}>显微日记 · 电脑导入桥</div><h1 className={styles.title}>从电脑文件夹添加显微图片</h1>
      <p className={styles.muted}>直接选择电脑里的图片或 TIFF。这里不经过微信聊天，也不会自动上传原始文件到云端；TIFF 原件继续留在你电脑原文件夹，小程序只接收用于记录和分享的 PNG 预览。</p>
      <label className={styles.picker}><span className={styles.button}>{busy?"处理中…":"选择电脑文件"}</span><input type="file" multiple disabled={busy} onChange={onFiles}/><div className={styles.hint}>文件选择框不限定扩展名；当前可预览 JPG/JPEG/PNG/GIF/WEBP/BMP/SVG/ICO/TIF/TIFF。显微镜私有格式如 CZI/LIF/ND2 暂不解析。</div></label>
      <div className={styles.list}>{items.map((item,index)=><div className={styles.item} key={`${item.name}-${index}`}>{item.name} · {item.width}×{item.height}{item.isTiff?` · TIFF · ${item.pageCount||1} 页`:""}</div>)}</div>
      {error&&<div className={styles.error}>{error}</div>}
      {!!items.length&&<button className={styles.button} type="button" onClick={returnToMini}>添加到显微日记（{items.length}）</button>}
      <div className={styles.hint}>{ready?"已连接显微日记小程序。":"页面加载完成后会连接显微日记小程序。"}</div>
    </section>
  </main>;
}
''')

# 6) Tests and privacy audit.
(ROOT/'scripts/test-unified-image-import.js').write_text("""const fs=require('node:fs')
const path=require('node:path')
const js=fs.readFileSync(path.join(__dirname,'..','miniprogram','pages','add','add.js'),'utf8')
const wxml=fs.readFileSync(path.join(__dirname,'..','miniprogram','pages','add','add.wxml'),'utf8')
const bridge=fs.readFileSync(path.join(__dirname,'..','miniprogram','pages','microscopy-import','microscopy-import.js'),'utf8')
const bridgeWxml=fs.readFileSync(path.join(__dirname,'..','miniprogram','pages','microscopy-import','microscopy-import.wxml'),'utf8')
for(const token of ['isDesktopClient()','openDesktopImportBridge(remain)','chooseCameraAlbum()',"sourceType:['album']",'consumeDesktopImportPending()'])if(!js.includes(token))throw new Error(`missing unified image import token: ${token}`)
if(js.includes('wx.chooseMessageFile'))throw new Error('image import must not depend on WeChat chat/message files')
if(js.includes('wx.chooseExternalFile'))throw new Error('desktop image import must use embedded web-view bridge, not unavailable chooseExternalFile')
if(!bridge.includes('https://cell-diary.vercel.app/microscopy-import'))throw new Error('embedded import production URL missing')
if(!bridge.includes('writeFileSync')||!bridge.includes('microscopy-import-v1'))throw new Error('web-view return bridge missing')
if(!bridgeWxml.includes('<web-view'))throw new Error('web-view bridge component missing')
if(!wxml.includes('添加图片')||!wxml.includes('电脑通过内嵌导入页直接选择本地图片或 TIFF'))throw new Error('unified add-image UI copy missing')
if(wxml.includes('bindtap="chooseTiff"'))throw new Error('separate TIFF UI entry must not return')
console.log('[OK] unified image import: mobile system album; desktop embedded local-file bridge; TIFF preview return; no chat-file dependency')
""")

# privacy audit: file selection now happens inside the declared web-view service, not via chooseExternalFile.
audit=ROOT/'scripts/audit-privacy-apis.js';a=audit.read_text()
a=a.replace("requireToken('wx.chooseExternalFile','选中的文件（电脑本地显微图片导入）')\n","requireToken('<web-view','选中的文件（电脑内嵌显微图片导入页）')\n")
a=a.replace("if(!manifest.includes('wx.chooseExternalFile'))throw new Error('privacy audit: desktop local file picker is not documented')\n","if(!manifest.includes('web-view'))throw new Error('privacy audit: embedded desktop file picker is not documented')\n")
a=a.replace('desktop local file picker enforced','embedded desktop file picker documented')
audit.write_text(a)

privacy=ROOT/'docs/WECHAT_PRIVACY_DECLARATIONS.md';p=privacy.read_text()
p=p.replace('- 电脑端图片入口使用 `wx.chooseExternalFile` 打开本地文件夹；若该 API 在某个 PC 微信版本不可用，产品会明确提示，而不会回退到 `wx.chooseMessageFile`。','- 电脑端图片入口使用小程序 `web-view` 打开 `https://cell-diary.vercel.app/microscopy-import`，由网页文件选择器直接选择电脑本地图片/TIFF；不使用 `wx.chooseMessageFile`，也不依赖微信聊天文件。')
p=p.replace('`wx.chooseExternalFile`','`web-view` 电脑导入页')
privacy.write_text(p)

# 7) Product/ops documentation.
(ROOT/'docs/EMBEDDED_MICROSCOPY_IMPORT.md').write_text("""# 电脑内嵌显微图片导入 v1

## 用户路径

电脑微信打开显微日记 → 新增记录 → 添加图片 → 内嵌 `web-view` 打开 `https://cell-diary.vercel.app/microscopy-import` → 直接从 Windows/macOS 文件夹选择图片/TIFF → 网页本地解码并生成 PNG 预览 → `wx.miniProgram.postMessage` 返回小程序 → 小程序写入本机 `USER_DATA_PATH` 并加入当前记录。

手机端保持 `wx.chooseMedia(sourceType:['album'])`，直接使用系统相册。

## 数据边界

- 网页第一版**不上传原始文件到服务器或对象存储**。
- TIFF 原文件继续留在电脑用户原文件夹；小程序保存 PNG 预览和描述性元数据。
- TIFF 预览为显示/记录用途，不替代科研原始数据。
- 普通图片同样在网页本地生成预览并返回小程序。
- 单文件 80 MB、2500 万像素保护；预览最长边 1600 px，消息过大时进一步缩到约 1024 px。

## 支持范围

当前网页预览：JPG/JPEG/PNG/GIF/WEBP/BMP/SVG/ICO/TIF/TIFF。CZI/LIF/ND2 等显微镜私有容器暂不解析，页面会明确提示。

## 微信后台必须配置一次

小程序 `web-view` 正式使用前，需要在微信公众平台把 `https://cell-diary.vercel.app` 配置为**业务域名**。这是微信平台级配置，GitHub 代码无法代替人工后台操作。

Vercel 正式站点必须保持 HTTPS 可访问；`/microscopy-import` 是公开的本地处理页，不承载登录或用户云端数据。

## 以后扩展

如果未来要做原始 TIFF/CZI/LIF/ND2 云归档，应在同一个导入桥上增加“用户明确确认后上传原文件”的独立流程；不能把当前本地处理自动升级成隐式云上传。
""")
