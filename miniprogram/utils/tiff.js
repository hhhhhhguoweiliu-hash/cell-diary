const UTIF=require('../vendor/utif/UTIF')

const MAX_FILE_BYTES=80*1024*1024
const MAX_PIXELS=25*1024*1024
const MAX_PREVIEW_EDGE=1600

function isTiffName(name){return /\.(tif|tiff)$/i.test(String(name||''))}
function firstTag(ifd,tag,fallback){const value=ifd&&ifd[tag];return Array.isArray(value)&&value.length?value[0]:fallback}
function bitsText(ifd){const value=ifd&&ifd.t258;return Array.isArray(value)&&value.length?value.join('/'):'未知'}
function compressionText(value){
  const names={1:'未压缩',2:'CCITT RLE',3:'CCITT Group 3',4:'CCITT Group 4',5:'LZW',6:'JPEG (old)',7:'JPEG',8:'Deflate',32773:'PackBits',32946:'Deflate'}
  return names[Number(value)]||`Compression ${value||'未知'}`
}
function asClamped(rgba){
  if(rgba instanceof Uint8ClampedArray)return rgba
  return new Uint8ClampedArray(rgba.buffer,rgba.byteOffset||0,rgba.byteLength)
}
function downsampleRgba(rgba,width,height,maxEdge=MAX_PREVIEW_EDGE){
  const src=asClamped(rgba),edge=Math.max(width,height)
  if(!width||!height||src.length<width*height*4)throw new Error('TIFF_PIXEL_DATA_INVALID')
  if(edge<=maxEdge)return {data:new Uint8ClampedArray(src),width,height,scale:1}
  const scale=maxEdge/edge,dw=Math.max(1,Math.round(width*scale)),dh=Math.max(1,Math.round(height*scale))
  const out=new Uint8ClampedArray(dw*dh*4)
  for(let y=0;y<dh;y++){
    const sy=Math.min(height-1,Math.floor(y/scale))
    for(let x=0;x<dw;x++){
      const sx=Math.min(width-1,Math.floor(x/scale)),si=(sy*width+sx)*4,di=(y*dw+x)*4
      out[di]=src[si];out[di+1]=src[si+1];out[di+2]=src[si+2];out[di+3]=src[si+3]
    }
  }
  return {data:out,width:dw,height:dh,scale}
}
function decodeBuffer(buffer,options={}){
  if(!buffer||!buffer.byteLength)throw new Error('TIFF_EMPTY')
  const ifds=UTIF.decode(buffer)
  if(!Array.isArray(ifds)||!ifds.length)throw new Error('TIFF_NO_IMAGE')
  const ifd=ifds[0]
  const rawWidth=Number(firstTag(ifd,'t256',0)),rawHeight=Number(firstTag(ifd,'t257',0))
  if(!rawWidth||!rawHeight)throw new Error('TIFF_DIMENSIONS_INVALID')
  if(rawWidth*rawHeight>Number(options.maxPixels||MAX_PIXELS))throw new Error('TIFF_PIXEL_LIMIT')
  UTIF.decodeImage(buffer,ifd)
  const rgba=UTIF.toRGBA8(ifd)
  const width=Number(ifd.width||rawWidth),height=Number(ifd.height||rawHeight)
  const preview=downsampleRgba(rgba,width,height,Number(options.maxPreviewEdge||MAX_PREVIEW_EDGE))
  const compression=Number(firstTag(ifd,'t259',0))
  return {
    data:preview.data,previewWidth:preview.width,previewHeight:preview.height,
    width,height,pageCount:ifds.length,bitsPerSample:bitsText(ifd),compression,compressionText:compressionText(compression),
    photometric:Number(firstTag(ifd,'t262',0)),samplesPerPixel:Number(firstTag(ifd,'t277',1)),previewScale:preview.scale
  }
}
function readArrayBuffer(filePath){
  return new Promise((resolve,reject)=>{
    try{
      wx.getFileSystemManager().readFile({filePath,success:r=>resolve(r.data),fail:reject})
    }catch(err){reject(err)}
  })
}
async function decodeFile(filePath,fileSize,options={}){
  if(Number(fileSize||0)>Number(options.maxFileBytes||MAX_FILE_BYTES))throw new Error('TIFF_FILE_LIMIT')
  return decodeBuffer(await readArrayBuffer(filePath),options)
}
function renderPreview(canvasId,decoded){
  return new Promise((resolve,reject)=>{
    wx.canvasPutImageData({
      canvasId,x:0,y:0,width:decoded.previewWidth,height:decoded.previewHeight,data:decoded.data,
      success:()=>wx.canvasToTempFilePath({canvasId,x:0,y:0,width:decoded.previewWidth,height:decoded.previewHeight,destWidth:decoded.previewWidth,destHeight:decoded.previewHeight,fileType:'png',quality:1,success:r=>resolve(r.tempFilePath),fail:reject}),
      fail:reject
    })
  })
}
function friendlyError(err){
  const code=String(err&&err.message||err||'')
  if(code.includes('TIFF_FILE_LIMIT'))return '这个 TIFF 超过 80 MB，手机端暂不解码；请先导出较小副本或在电脑端处理。'
  if(code.includes('TIFF_PIXEL_LIMIT'))return '这个 TIFF 像素过大，手机端为避免闪退暂不解码（当前上限约 2500 万像素）。'
  if(code.includes('TIFF_NO_IMAGE')||code.includes('TIFF_DIMENSIONS_INVALID'))return '没有识别到可显示的 TIFF 图像。'
  return '这个 TIFF 暂时无法生成预览，可能使用了特殊显微镜私有编码。原文件未加入记录。'
}

module.exports={MAX_FILE_BYTES,MAX_PIXELS,MAX_PREVIEW_EDGE,isTiffName,downsampleRgba,decodeBuffer,decodeFile,renderPreview,friendlyError,compressionText}
