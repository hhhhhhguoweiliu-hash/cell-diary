'use strict'
const { XMLParser, XMLValidator } = require('fast-xml-parser')
const parser = new XMLParser({ parseTagValue: false, trimValues: true, ignoreAttributes: false })
function decode(text) {
  if (Buffer.byteLength(text, 'utf8') > 65536) throw Error('CALLBACK_BODY_TOO_LARGE')
  if (!text.trim().startsWith('<')) {
    const body=JSON.parse(text)
    if(!body||typeof body!=='object'||Array.isArray(body))throw Error('CALLBACK_JSON_INVALID')
    return {body,format:'json'}
  }
  if (/<!DOCTYPE|<!ENTITY/i.test(text) || XMLValidator.validate(text) !== true) throw Error('CALLBACK_XML_INVALID')
  const parsed = parser.parse(text)
  if (!parsed.xml || typeof parsed.xml !== 'object' || Array.isArray(parsed.xml)) throw Error('CALLBACK_XML_INVALID')
  for (const key of ['Event', 'OutTradeNo', 'OpenId', 'Env']) {
    if (parsed.xml[key] != null && typeof parsed.xml[key] !== 'string') throw Error('CALLBACK_XML_INVALID')
  }
  return { body: parsed.xml, format: 'xml' }
}
function ack(code, message, format) {
  const safe = code === 0 ? 'success' : (/^[A-Z_]+$/.test(message) ? message : 'PAYMENT_CALLBACK_FAILED')
  return format === 'xml'
    ? { body: `<xml><ErrCode>${code}</ErrCode><ErrMsg><![CDATA[${safe}]]></ErrMsg></xml>`, contentType: 'application/xml; charset=utf-8' }
    : { body: { ErrCode: code, ErrMsg: safe }, contentType: 'application/json; charset=utf-8' }
}
module.exports = { decode, ack }
