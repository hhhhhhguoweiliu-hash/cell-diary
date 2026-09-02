"use client";

import Script from "next/script";
import { ChangeEvent, useMemo, useState } from "react";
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
