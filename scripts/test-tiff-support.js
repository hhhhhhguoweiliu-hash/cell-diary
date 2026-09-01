const assert=require('node:assert/strict')
const path=require('node:path')
const tiff=require(path.join(__dirname,'..','miniprogram','utils','tiff'))

function tinyGrayTiff(value=128){
  const entries=[
    [256,3,1,1],[257,3,1,1],[258,3,1,8],[259,3,1,1],[262,3,1,1],
    [273,4,1,122],[277,3,1,1],[278,4,1,1],[279,4,1,1]
  ]
  const bytes=new Uint8Array(123),view=new DataView(bytes.buffer)
  bytes[0]=0x49;bytes[1]=0x49;view.setUint16(2,42,true);view.setUint32(4,8,true)
  view.setUint16(8,entries.length,true)
  entries.forEach((entry,index)=>{
    const off=10+index*12,tag=entry[0],type=entry[1],count=entry[2],val=entry[3]
    view.setUint16(off,tag,true);view.setUint16(off+2,type,true);view.setUint32(off+4,count,true)
    if(type===3){view.setUint16(off+8,val,true);view.setUint16(off+10,0,true)}else view.setUint32(off+8,val,true)
  })
  view.setUint32(118,0,true);bytes[122]=value
  return bytes.buffer
}

assert.equal(tiff.isTiffName('ARPE19_12h.tif'),true)
assert.equal(tiff.isTiffName('sample.TIFF'),true)
assert.equal(tiff.isTiffName('sample.png'),false)

const decoded=tiff.decodeBuffer(tinyGrayTiff(128),{maxPreviewEdge:1600,maxPixels:100})
assert.equal(decoded.width,1)
assert.equal(decoded.height,1)
assert.equal(decoded.pageCount,1)
assert.equal(decoded.bitsPerSample,'8')
assert.equal(decoded.compression,1)
assert.equal(decoded.compressionText,'未压缩')
assert.equal(decoded.data.length,4)
assert.equal(decoded.data[3],255)

const src=new Uint8ClampedArray(4*4*2)
for(let i=0;i<src.length;i+=4){src[i]=i;src[i+1]=i+1;src[i+2]=i+2;src[i+3]=255}
const down=tiff.downsampleRgba(src,4,2,2)
assert.equal(down.width,2)
assert.equal(down.height,1)
assert.equal(down.data.length,8)

assert.throws(()=>tiff.decodeBuffer(tinyGrayTiff(),{maxPixels:0.5}),/TIFF_PIXEL_LIMIT/)
console.log('[OK] TIFF support: detection, decode metadata, RGBA preview and downsampling')
