var He=class extends Error{},Ln=class extends He{constructor(e,t){super(e,{cause:t?.cause}),this.executionError=t?.executionError}},cn=class extends He{constructor(e,t,n){super(t,{cause:n?.cause}),this.code=e,this.reason=n?.reason??"unknown",this.objectId=n?.objectId}},_l={notFound:e=>`Transaction ${e} not found`},so=class extends He{constructor(e,t,n){super(_l[e](t),n),this.reason=e,this.digest=t}};function Mt(e){if(e===429)return"RateLimited";if(e===503)return"Unavailable";if(e!==501&&(e===408||e>=500))return"ServerError"}var ie=class extends He{constructor(e,t={}){super(e,{cause:t.cause}),this.name="SuiGraphQLRequestError",this.reason=t.reason}};var io=class oo{#n;#t;constructor({prefix:t,cache:n}={}){this.#n=t??[],this.#t=n??new Map}read(t,n){let r=[this.#n,...t].join(":");if(this.#t.has(r))return this.#t.get(r);let s=n();return this.#t.set(r,s),typeof s=="object"&&s!==null&&"then"in s?Promise.resolve(s).then(i=>(this.#t.set(r,i),i)).catch(i=>{throw this.#t.delete(r),i}):s}readSync(t,n){let r=[this.#n,...t].join(":");if(this.#t.has(r))return this.#t.get(r);let s=n();return this.#t.set(r,s),s}clear(t){let n=[...this.#n,...t??[]].join(":");if(!n){this.#t.clear();return}for(let r of this.#t.keys())r.startsWith(n)&&this.#t.delete(r)}scope(t){return new oo({prefix:[...this.#n,...Array.isArray(t)?t:[t]],cache:this.#t})}};var Vn=class{constructor({network:e,base:t,cache:n=t?.cache??new io}){this.network=e,this.base=t??this,this.cache=n}$extend(...e){let t=Object.fromEntries(e.map(r=>[r.name,r.register(this)])),n=new Map;return new Proxy(this,{get(r,s,i){if(typeof s=="string"&&s in t)return t[s];let o=Reflect.get(r,s,i);return typeof o=="function"?s==="$extend"?o.bind(i):(n.has(s)||n.set(s,o.bind(r)),n.get(s)):o}})}};function Qr(e){let t=new AbortController,n=()=>t.abort(e?.reason);return e?.aborted?n():e?.addEventListener("abort",n,{once:!0}),{controller:t,dispose:()=>e?.removeEventListener("abort",n)}}function Rl(e,t){return new Promise((n,r)=>{let s=()=>r(t.reason);e.then(n,r).finally(()=>t.removeEventListener("abort",s)),t.aborted?s():t.addEventListener("abort",s,{once:!0})})}function $n(e,t){let n,r=new DOMException("The iteration was ended","AbortError");async function*s(){let c=Qr(t),l=c.controller.signal;n=c.controller;let f;try{for(l.throwIfAborted(),f=e(l);;){let d;try{d=await Rl(f.next(),l)}catch(p){if(p===r)return;throw p}if(d.done)return;yield d.value}}finally{c.controller.abort(),c.dispose(),f?.return(void 0).catch(()=>{})}}let i=s(),o=i.return.bind(i);i.return=c=>(n?.abort(r),o(c));let a=i.throw.bind(i);return i.throw=c=>(n?.abort(r),a(c)),i}function vt(e,t){return new Promise((n,r)=>{if(t.aborted)return r(t.reason);let s=()=>{clearTimeout(i),r(t.reason)},i=setTimeout(()=>{t.removeEventListener("abort",s),n()},e);t.addEventListener("abort",s,{once:!0})})}var Dl=/^(?!.*(^(?!@)|[-.@])($|[-.@]))(?:[a-z0-9-]{0,63}(?:\.[a-z0-9-]{0,63})*)?@[a-z0-9-]{0,63}$/i,xl=/^(?!.*(^|[-.])($|[-.]))(?:[a-z0-9-]{0,63}\.)+sui$/i;function ao(e){return e.length>235?!1:e.includes("@")?Dl.test(e):xl.test(e)}var jl=/^([a-z0-9]+(?:-[a-z0-9]+)*)$/,Bl=/^\d+$/,Ml=64,Zr="/",ft=e=>{let t=e.split(Zr);if(t.length<2||t.length>3)return!1;let[n,r,s]=t;return s!==void 0&&!Bl.test(s)||!ao(n)?!1:jl.test(r)&&r.length<Ml};var co=class{constructor(e){this.bytePosition=0,this.dataView=new DataView(e.buffer,e.byteOffset,e.byteLength),this.bytes=new Uint8Array(e.buffer,e.byteOffset,e.byteLength)}shift(e){return this.bytePosition+=e,this}read8(){let e=this.bytePosition;if(e>=this.bytes.length)throw new RangeError("Offset is outside the bounds of the DataView");return this.bytePosition=e+1,this.bytes[e]}read16(){let e=this.dataView.getUint16(this.bytePosition,!0);return this.shift(2),e}read32(){let e=this.dataView.getUint32(this.bytePosition,!0);return this.shift(4),e}read64(){let e=this.dataView.getBigUint64(this.bytePosition,!0);return this.shift(8),e.toString(10)}read128(){let e=BigInt(this.read64()),t=BigInt(this.read64()).toString(16)+e.toString(16).padStart(16,"0");return BigInt("0x"+t).toString(10)}read256(){let e=BigInt(this.read128()),t=BigInt(this.read128()).toString(16)+e.toString(16).padStart(32,"0");return BigInt("0x"+t).toString(10)}readBytes(e){if(this.bytePosition+e>this.bytes.length)throw new RangeError("Offset is outside the bounds of the DataView");let t=this.bytePosition+this.dataView.byteOffset,n=new Uint8Array(this.dataView.buffer,t,e);return this.shift(e),n}readULEB(){let e=this.bytes,t=this.bytePosition,n=0,r=1;for(;;){if(t>=e.length)throw new Error("ULEB decode error: buffer overflow");let s=e[t++];if(n+=(s&127)*r,(s&128)===0){if(s===0&&t-this.bytePosition>1)throw new Error("ULEB decode error: non-canonical encoding");break}r*=128}if(!(n<=Number.MAX_SAFE_INTEGER))throw new Error("ULEB decode error: value exceeds MAX_SAFE_INTEGER");return this.bytePosition=t,n}readVec(e){let t=this.readULEB(),n=[];for(let r=0;r<t;r++)n.push(e(this,r,t));return n}};var lo="123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz",uo=Array.from(lo,e=>e.charCodeAt(0)),fo=new Int8Array(128).fill(-1);for(let e=0;e<58;e++)fo[lo.charCodeAt(e)]=e;var Fn=58**5;function Pl(e){return e instanceof Uint8Array||ArrayBuffer.isView(e)&&e.constructor.name==="Uint8Array"&&e.BYTES_PER_ELEMENT===1}function Ie(e){if(!Pl(e))throw new TypeError("toBase58 expects a Uint8Array");let t=e.length,n=0;for(;n<t&&e[n]===0;)n++;let r=[],s=n;for((t-n)%2===1&&r.push(e[s++]);s<t;s+=2){let a=e[s]*256+e[s+1];for(let c=0;c<r.length;c++){let l=r[c]*65536+a;a=Math.floor(l/Fn),r[c]=l-a*Fn}for(;a>0;){let c=Math.floor(a/Fn);r.push(a-c*Fn),a=c}}let i=[];for(let a=0;a<n;a++)i.push(uo[0]);for(let a=r.length-1;a>=0;a--){let c=r[a],l=i.length,f=a===r.length-1?0:5;for(let d=0;d<5&&(c>0||d<f);d++){let p=Math.floor(c/58);i.push(uo[c-p*58]),c=p}for(let d=l,p=i.length-1;d<p;d++,p--){let h=i[d];i[d]=i[p],i[p]=h}}let o="";for(let a=0;a<i.length;a+=8192)o+=String.fromCharCode.apply(null,i.slice(a,a+8192));return o}function $e(e){if(typeof e!="string")throw new TypeError("fromBase58 expects a string");let t=e.length,n=0;for(;n<t&&e.charCodeAt(n)===49;)n++;let r=[],s=n,i=(t-n)%5;for(;s<t;){let l=s===n&&i!==0?i:5,f=0,d=1;for(let p=0;p<l;p++){let h=e.charCodeAt(s+p),v=h<128?fo[h]:-1;if(v<0)throw new Error(`Invalid base58 character "${e[s+p]}"`);f=f*58+v,d*=58}s+=l;for(let p=0;p<r.length;p++){let h=r[p]*d+f;f=Math.floor(h/65536),r[p]=h-f*65536}for(;f>0;)r.push(f%65536),f=Math.floor(f/65536)}let o=r.length*2;o>0&&r[r.length-1]<256&&o--;let a=new Uint8Array(n+o),c=a.length-1;for(let l=0;l<r.length;l++)a[c--]=r[l]&255,c>=n&&(a[c--]=r[l]>>8);return a}function B(e){let t=atob(e),n=new Uint8Array(t.length);for(let r=0;r<t.length;r++)n[r]=t.charCodeAt(r);return n}var Kr=8192;function F(e){if(e.length<=Kr)return btoa(String.fromCharCode.apply(null,e));let t="";for(let n=0;n<e.length;n+=Kr){let r=e.slice(n,n+Kr);t+=String.fromCharCode.apply(null,r)}return btoa(t)}function wt(e){let t=e.startsWith("0x")?e.slice(2):e,n=t.length%2===0?t:`0${t}`,r=new Uint8Array(n.length/2);for(let s=0;s<r.length;s++){let i=po(n.charCodeAt(s*2)),o=po(n.charCodeAt(s*2+1));if(i<0||o<0)throw new Error(`Invalid hex string ${e}`);r[s]=i*16+o}return r}function po(e){return e>=48&&e<=57?e-48:e>=97&&e<=102?e-87:e>=65&&e<=70?e-55:-1}var Ul=Array.from({length:256},(e,t)=>t.toString(16).padStart(2,"0"));function Te(e){let t="";for(let n=0;n<e.length;n++)t+=Ul[e[n]];return t}function dt(e,t){return Array.from({length:Math.ceil(e.length/t)},(n,r)=>e.slice(r*t,(r+1)*t))}var Gn=class{constructor(e,t){if(typeof e!="function")throw new TypeError(`DataLoader must be constructed with a function which accepts Array<key> and returns Promise<Array<value>>, but got: ${e}.`);this._batchLoadFn=e,this._maxBatchSize=Fl(t),this._batchScheduleFn=Gl(t),this._cacheKeyFn=zl(t),this._cacheMap=Wl(t),this._batch=null,this.name=Jl(t)}load(e){if(e==null)throw new TypeError(`The loader.load() function must be called with a value, but got: ${String(e)}.`);let t=Vl(this),n=this._cacheMap,r;if(n){r=this._cacheKeyFn(e);let i=n.get(r);if(i){let o=t.cacheHits||(t.cacheHits=[]);return new Promise(a=>{o.push(()=>{a(i)})})}}t.keys.push(e);let s=new Promise((i,o)=>{t.callbacks.push({resolve:i,reject:o})});return n&&n.set(r,s),s}loadMany(e){if(!mo(e))throw new TypeError(`The loader.loadMany() function must be called with Array<key>, but got: ${e}.`);let t=[];for(let n=0;n<e.length;n++)t.push(this.load(e[n]).catch(r=>r));return Promise.all(t)}clear(e){let t=this._cacheMap;if(t){let n=this._cacheKeyFn(e);t.delete(n)}return this}clearAll(){let e=this._cacheMap;return e&&e.clear(),this}prime(e,t){let n=this._cacheMap;if(n){let r=this._cacheKeyFn(e);if(n.get(r)===void 0){let s;t instanceof Error?(s=Promise.reject(t),s.catch(()=>{})):s=Promise.resolve(t),n.set(r,s)}}return this}},Ll=typeof process=="object"&&typeof process.nextTick=="function"?function(e){es||(es=Promise.resolve()),es.then(()=>{process.nextTick(e)})}:typeof setImmediate=="function"?function(e){setImmediate(e)}:function(e){setTimeout(e)},es;function Vl(e){let t=e._batch;if(t!==null&&!t.hasDispatched&&t.keys.length<e._maxBatchSize)return t;let n={hasDispatched:!1,keys:[],callbacks:[]};return e._batch=n,e._batchScheduleFn(()=>{$l(e,n)}),n}function $l(e,t){if(t.hasDispatched=!0,t.keys.length===0){ns(t);return}let n;try{n=e._batchLoadFn(t.keys)}catch(r){return ts(e,t,new TypeError(`DataLoader must be constructed with a function which accepts Array<key> and returns Promise<Array<value>>, but the function errored synchronously: ${String(r)}.`))}if(!n||typeof n.then!="function")return ts(e,t,new TypeError(`DataLoader must be constructed with a function which accepts Array<key> and returns Promise<Array<value>>, but the function did not return a Promise: ${String(n)}.`));Promise.resolve(n).then(r=>{if(!mo(r))throw new TypeError(`DataLoader must be constructed with a function which accepts Array<key> and returns Promise<Array<value>>, but the function did not return a Promise of an Array: ${String(r)}.`);if(r.length!==t.keys.length)throw new TypeError(`DataLoader must be constructed with a function which accepts Array<key> and returns Promise<Array<value>>, but the function did not return a Promise of an Array of the same length as the Array of keys.

Keys:
${String(t.keys)}

Values:
${String(r)}`);ns(t);for(let s=0;s<t.callbacks.length;s++){let i=r[s];i instanceof Error?t.callbacks[s].reject(i):t.callbacks[s].resolve(i)}}).catch(r=>{ts(e,t,r)})}function ts(e,t,n){ns(t);for(let r=0;r<t.keys.length;r++)e.clear(t.keys[r]),t.callbacks[r].reject(n)}function ns(e){if(e.cacheHits)for(let t=0;t<e.cacheHits.length;t++)e.cacheHits[t]()}function Fl(e){if(!(!e||e.batch!==!1))return 1;let t=e&&e.maxBatchSize;if(t===void 0)return 1/0;if(typeof t!="number"||t<1)throw new TypeError(`maxBatchSize must be a positive number: ${t}`);return t}function Gl(e){let t=e&&e.batchScheduleFn;if(t===void 0)return Ll;if(typeof t!="function")throw new TypeError(`batchScheduleFn must be a function: ${t}`);return t}function zl(e){let t=e&&e.cacheKeyFn;if(t===void 0)return n=>n;if(typeof t!="function")throw new TypeError(`cacheKeyFn must be a function: ${t}`);return t}function Wl(e){if(!(!e||e.cache!==!1))return null;let t=e&&e.cacheMap;if(t===void 0)return new Map;if(t!==null){let n=["get","set","delete","clear"].filter(r=>t&&typeof t[r]!="function");if(n.length!==0)throw new TypeError("Custom cacheMap missing methods: "+n.join(", "))}return t}function Jl(e){return e&&e.name?e.name:null}function mo(e){return typeof e=="object"&&e!==null&&"length"in e&&typeof e.length=="number"&&(e.length===0||e.length>0&&Object.prototype.hasOwnProperty.call(e,e.length-1))}function rs(e,t){switch(t){case"base58":return Ie(e);case"base64":return F(e);case"hex":return Te(e);default:throw new Error("Unsupported encoding, supported values are: base64, hex")}}function un(e,t=["<",">"]){let[n,r]=t,s=[],i="",o=0;for(let a=0;a<e.length;a++){let c=e[a];if(c===n&&o++,c===r&&o--,o===0&&c===","){s.push(i.trim()),i="";continue}i+=c}return s.push(i.trim()),s}function Et(e){let t=BigInt(e),n=[],r=0;if(t<0n)throw new TypeError(`Invalid ULEB128 value: ${e}. Expected a non-negative integer`);if(t===0n)return[0];for(;t>0;)n[r]=Number(t&127n),t>>=7n,t>0n&&(n[r]|=128),r+=1;return n}var ho=class{constructor({initialSize:e=1024,maxSize:t=1/0,allocateSize:n=1024}={}){this.bytePosition=0,this.size=e,this.maxSize=t,this.allocateSize=n,this.dataView=new DataView(new ArrayBuffer(e)),this.bytes=new Uint8Array(this.dataView.buffer)}ensureSizeOrGrow(e){let t=this.bytePosition+e;if(t>this.size){let n=Math.min(this.maxSize,Math.max(this.size+t,this.size+this.allocateSize));if(t>n)throw new Error(`Attempting to serialize to BCS, but buffer does not have enough size. Allocated size: ${this.size}, Max size: ${this.maxSize}, Required size: ${t}`);this.size=n;let r=new ArrayBuffer(this.size),s=new Uint8Array(r);s.set(this.bytes),this.dataView=new DataView(r),this.bytes=s}}shift(e){return this.bytePosition+=e,this}write8(e){return this.ensureSizeOrGrow(1),this.bytes[this.bytePosition]=Number(e),this.shift(1)}writeBytes(e){return this.ensureSizeOrGrow(e.length),this.bytes.set(e,this.bytePosition),this.shift(e.length)}write16(e){return this.ensureSizeOrGrow(2),this.dataView.setUint16(this.bytePosition,Number(e),!0),this.shift(2)}write32(e){return this.ensureSizeOrGrow(4),this.dataView.setUint32(this.bytePosition,Number(e),!0),this.shift(4)}write64(e){return this.writeBigLittleEndian(BigInt(e),8)}write128(e){return this.writeBigLittleEndian(BigInt(e),16)}write256(e){return this.writeBigLittleEndian(BigInt(e),32)}writeBigLittleEndian(e,t){this.ensureSizeOrGrow(t);let n=e>0n?e:0n;for(let r=0;r<t;r+=8)this.dataView.setBigUint64(this.bytePosition+r,BigInt.asUintN(64,n),!0),n>>=64n;return this.shift(t)}writeULEB(e){if(e>=0&&Number.isSafeInteger(e)){let t=e;for(;t>=128;)this.write8(t%128|128),t=Math.floor(t/128);return this.write8(t)}return Et(e).forEach(t=>this.write8(t)),this}writeVec(e,t){return this.writeULEB(e.length),Array.from(e).forEach((n,r)=>t(this,n,r,e.length)),this}*[Symbol.iterator](){for(let e=0;e<this.bytePosition;e++)yield this.dataView.getUint8(e);return this.toBytes()}toBytes(){return new Uint8Array(this.dataView.buffer.slice(0,this.bytePosition))}toString(e){return rs(this.toBytes(),e)}};var pe=class yo{#n;#t;#r=null;#s=null;#o=null;constructor(t){this.name=t.name,this.read=t.read,this.serializedSize=t.serializedSize??(()=>null),this.#n=t.write,this.#t=t.serialize??((n,r)=>{let s=new ho({initialSize:this.serializedSize(n)??void 0,...r});return this.#n(n,s),s.toBytes()}),this.validate=t.validate??(()=>{})}write(t,n){if(this.#r&&this.validate===this.#o){this.#r(t,n);return}this.validate(t),this.#n(t,n)}serialize(t,n){return this.#s&&this.validate===this.#o?new ss(this,this.#s(t,n)):(this.validate(t),new ss(this,this.#t(t,n)))}parse(t){let n=new co(t);return this.read(n)}fromHex(t){return this.parse(wt(t))}fromBase58(t){return this.parse($e(t))}fromBase64(t){return this.parse(B(t))}transform({name:t,input:n,output:r,validate:s}){let i=new yo({name:t??this.name,read:o=>r?r(this.read(o)):this.read(o),write:(o,a)=>this.#n(n?n(o):o,a),serializedSize:o=>this.serializedSize(n?n(o):o),serialize:(o,a)=>this.#t(n?n(o):o,a),validate:o=>{s?.(o),this.validate(n?n(o):o)}});return i.#o=i.validate,i.#r=(o,a)=>{s?.(o);let c=n?n(o):o;this.validate(c),this.#n(c,a)},i.#s=(o,a)=>{s?.(o);let c=n?n(o):o;return this.validate(c),this.#t(c,a)},i}},go=Symbol.for("@mysten/serialized-bcs");function Pt(e){return!!e&&typeof e=="object"&&e[go]===!0}var ss=class{#n;#t;get[go](){return!0}constructor(e,t){this.#n=e,this.#t=t}toBytes(){return this.#t}toHex(){return Te(this.#t)}toBase64(){return F(this.#t)}toBase58(){return Ie(this.#t)}parse(){return this.#n.parse(this.#t)}};function ln({size:e,...t}){return new pe({...t,serializedSize:()=>e})}function zn({readMethod:e,writeMethod:t,...n}){return ln({...n,read:r=>r[e](),write:(r,s)=>s[t](r),validate:r=>{if(typeof r=="number"&&!Number.isInteger(r)||r<0||r>n.maxValue)throw new TypeError(`Invalid ${n.name} value: ${r}. Expected value in range 0-${n.maxValue}`);n.validate?.(r)}})}function Wn({readMethod:e,writeMethod:t,...n}){return ln({...n,read:r=>r[e](),write:(r,s)=>s[t](BigInt(r)),validate:r=>{let s=BigInt(r);if(s<0||s>n.maxValue)throw new TypeError(`Invalid ${n.name} value: ${s}. Expected value in range 0-${n.maxValue}`);n.validate?.(s)}})}function bo({serialize:e,...t}){let n=new pe({...t,serialize:e,write:(r,s)=>{for(let i of n.serialize(r).toBytes())s.write8(i)}});return n}function To({toBytes:e,fromBytes:t,...n}){return new pe({...n,read:r=>{let s=r.readULEB();return t(r.readBytes(s))},write:(r,s)=>{let i=e(r);s.writeULEB(i.length),s.writeBytes(i)},serialize:r=>{let s=e(r),i=Et(s.length),o=new Uint8Array(i.length+s.length);return o.set(i,0),o.set(s,i.length),o},validate:r=>{if(typeof r!="string")throw new TypeError(`Invalid ${n.name} value: ${r}. Expected string`);n.validate?.(r)}})}function vo(e){let t=null;function n(){return t||(t=e()),t}return new pe({name:"lazy",read:r=>n().read(r),serializedSize:r=>n().serializedSize(r),write:(r,s)=>n().write(r,s),serialize:(r,s)=>n().serialize(r,s).toBytes()})}var Jn=class extends pe{constructor({name:e,fields:t,...n}){let r=Object.keys(t),s=r.map(o=>t[o]),i=r.length;super({name:e,serializedSize:o=>{let a=0;for(let c=0;c<i;c++){let l=s[c].serializedSize(o[r[c]]);if(l==null)return null;a+=l}return a},read:o=>{let a={};for(let c=0;c<i;c++)a[r[c]]=s[c].read(o);return a},write:(o,a)=>{for(let c=0;c<i;c++)s[c].write(o[r[c]],a)},...n,validate:o=>{if(n?.validate?.(o),typeof o!="object"||o==null)throw new TypeError(`Expected object, found ${typeof o}`)}})}},qn=class extends pe{constructor({fields:e,...t}){let n=Object.entries(e),r=new Map(n.map(([s],i)=>[s,i]));super({read:s=>{let i=s.readULEB(),o=n[i];if(!o)throw new TypeError(`Unknown value ${i} for enum ${t.name}`);let[a,c]=o,l=c?.read(s)??!0;if(a==="__proto__")return{[a]:l,$kind:a};let f={};return f[a]=l,f.$kind=a,f},write:(s,i)=>{for(let o of Object.keys(s)){let a=r.get(o);if(a!==void 0){i.writeULEB(a),n[a][1]?.write(s[o],i);return}}},...t,validate:s=>{if(t?.validate?.(s),typeof s!="object"||s==null)throw new TypeError(`Expected object, found ${typeof s}`);let i=0;for(let o of Object.keys(s))s[o]!==void 0&&r.has(o)&&i++;if(i!==1)throw new TypeError(`Expected object with one key, but found ${i} for type ${t.name}}`)}})}},Hn=class extends pe{constructor({fields:e,name:t,...n}){super({name:t??`(${e.map(r=>r.name).join(", ")})`,serializedSize:r=>{let s=0;for(let i=0;i<e.length;i++){let o=e[i].serializedSize(r[i]);if(o==null)return null;s+=o}return s},read:r=>{let s=[];for(let i of e)s.push(i.read(r));return s},write:(r,s)=>{for(let i=0;i<e.length;i++)e[i].write(r[i],s)},...n,validate:r=>{if(n?.validate?.(r),!Array.isArray(r))throw new TypeError(`Expected array, found ${typeof r}`);if(r.length!==e.length)throw new TypeError(`Expected array of length ${e.length}, found ${r.length}`)}})}};function ql(e,t,n){return new pe({read:r=>{let s=new Array(e);for(let i=0;i<e;i++)s[i]=t.read(r);return s},write:(r,s)=>{for(let i of r)t.write(i,s)},...n,name:n?.name??`${t.name}[${e}]`,validate:r=>{if(n?.validate?.(r),!r||typeof r!="object"||!("length"in r))throw new TypeError(`Expected array, found ${typeof r}`);if(r.length!==e)throw new TypeError(`Expected array of length ${e}, found ${r.length}`)}})}function Hl(e){let t=`Option<${e.name}>`;return new pe({name:t,read:n=>{let r=n.readULEB();if(r===0)return null;if(r===1)return e.read(n);throw new TypeError(`Unknown value ${r} for enum ${t}`)},write:(n,r)=>{if(n==null){r.write8(0);return}r.write8(1),e.write(n,r)}})}function Xl(e,t){return new pe({read:n=>{let r=n.readULEB(),s=new Array(r);for(let i=0;i<r;i++)s[i]=e.read(n);return s},write:(n,r)=>{r.writeULEB(n.length);for(let s of n)e.write(s,r)},...t,name:t?.name??`vector<${e.name}>`,validate:n=>{if(t?.validate?.(n),!n||typeof n!="object"||!("length"in n))throw new TypeError(`Expected array, found ${typeof n}`)}})}function is(e,t){for(let n=0;n<Math.min(e.length,t.length);n++)if(e[n]!==t[n])return e[n]-t[n];return e.length-t.length}function Yl(e,t){return new pe({name:`Map<${e.name}, ${t.name}>`,read:n=>{let r=n.readULEB(),s=new Map;for(let i=0;i<r;i++)s.set(e.read(n),t.read(n));return s},write:(n,r)=>{let s=[...n.entries()].map(([i,o])=>[e.serialize(i).toBytes(),o]);s.sort(([i],[o])=>is(i,o)),r.writeULEB(s.length);for(let[i,o]of s)r.writeBytes(i),t.write(o,r)}})}var Ql,Zl;function wo(){return Zl??=new TextDecoder("utf-8",{fatal:!0,ignoreBOM:!0})}var Kl=64;function ef(e){if(e.length<=Kl){let t="";for(let n=0;n<e.length;n++){let r=e[n];if(r>=128)return wo().decode(e);t+=String.fromCharCode(r)}return t}return wo().decode(e)}var u={u8(e){return zn({readMethod:"read8",writeMethod:"write8",size:1,maxValue:2**8-1,...e,name:e?.name??"u8"})},u16(e){return zn({readMethod:"read16",writeMethod:"write16",size:2,maxValue:2**16-1,...e,name:e?.name??"u16"})},u32(e){return zn({readMethod:"read32",writeMethod:"write32",size:4,maxValue:2**32-1,...e,name:e?.name??"u32"})},u64(e){return Wn({readMethod:"read64",writeMethod:"write64",size:8,maxValue:2n**64n-1n,...e,name:e?.name??"u64"})},u128(e){return Wn({readMethod:"read128",writeMethod:"write128",size:16,maxValue:2n**128n-1n,...e,name:e?.name??"u128"})},u256(e){return Wn({readMethod:"read256",writeMethod:"write256",size:32,maxValue:2n**256n-1n,...e,name:e?.name??"u256"})},bool(e){return ln({size:1,read:t=>{let n=t.read8();if(n>1)throw new TypeError(`Invalid bool value: expected 0 or 1, found ${n}`);return n===1},write:(t,n)=>n.write8(t?1:0),...e,name:e?.name??"bool",validate:t=>{if(e?.validate?.(t),typeof t!="boolean")throw new TypeError(`Expected boolean, found ${typeof t}`)}})},uleb128(e){return bo({read:t=>t.readULEB(),serialize:t=>Uint8Array.from(Et(t)),...e,name:e?.name??"uleb128"})},bytes(e,t){return ln({size:e,read:n=>n.readBytes(e),write:(n,r)=>{r.writeBytes(n instanceof Uint8Array?n:new Uint8Array(n))},...t,name:t?.name??`bytes[${e}]`,validate:n=>{if(t?.validate?.(n),!n||typeof n!="object"||!("length"in n))throw new TypeError(`Expected array, found ${typeof n}`);if(n.length!==e)throw new TypeError(`Expected array of length ${e}, found ${n.length}`)}})},byteVector(e){return new pe({read:t=>{let n=t.readULEB();return t.readBytes(n)},write:(t,n)=>{let r=t instanceof Uint8Array?t:new Uint8Array(t);n.writeULEB(r.length),n.writeBytes(r)},...e,name:e?.name??"vector<u8>",serializedSize:t=>{let n="length"in t?t.length:null;return n==null?null:Et(n).length+n},validate:t=>{if(e?.validate?.(t),!t||typeof t!="object"||!("length"in t))throw new TypeError(`Expected array, found ${typeof t}`)}})},string(e){return To({toBytes:t=>(Ql??=new TextEncoder).encode(t),fromBytes:ef,...e,name:e?.name??"string"})},fixedArray:ql,option:Hl,vector:Xl,tuple(e,t){return new Hn({fields:e,...t})},struct(e,t,n){return new Jn({name:e,fields:t,...n})},enum(e,t,n){return new qn({name:e,fields:t,...n})},map:Yl,lazy(e){return vo(e)}};var Xe=32;function Oe(e){return sf(e)&&of(e)===Xe}var tf=/^[a-zA-Z][a-zA-Z0-9_]*$/;function Xn(e){return tf.test(e)}var nf=["bool","u8","u16","u32","u64","u128","u256","address","signer"],rf=/^vector<(.+)>$/;function Eo(e){if(nf.includes(e))return!0;let t=e.match(rf);return t?Eo(t[1]):e.includes("::")?os(e):!1}function ko(e){return!Oe(e.address)&&!ft(e.address)||!Xn(e.module)||!Xn(e.name)?!1:e.typeParams.every(t=>typeof t=="string"?Eo(t):ko(t))}function os(e){try{return ko(Fe(e))}catch{return!1}}function So(e){if(e.startsWith("vector<")){if(!e.endsWith(">"))throw new Error(`Invalid type tag: ${e}`);let t=e.slice(7,-1);if(!t)throw new Error(`Invalid type tag: ${e}`);let n=So(t);return typeof n=="string"?`vector<${n}>`:`vector<${H(n)}>`}return e.includes("::")?Fe(e):e}function Fe(e){let t=e.split("::");if(t.length<3)throw new Error(`Invalid struct tag: ${e}`);let[n,r]=t;if(!n||!r)throw new Error(`Invalid struct tag: ${e}`);let s=ft(n),i=e.slice(n.length+r.length+4),o=i.includes("<")?i.slice(0,i.indexOf("<")):i;if(!o||i.includes("<")&&!i.endsWith(">"))throw new Error(`Invalid struct tag: ${e}`);let a=i.includes("<")?un(i.slice(i.indexOf("<")+1,i.lastIndexOf(">"))).map(c=>So(c.trim())):[];return{address:s?n:S(n),module:r,name:o,typeParams:a}}function H(e){if(typeof e=="string"&&e.startsWith("vector<"))throw new Error("normalizeStructTag does not support vector types. Use normalizeTypeTag instead.");let{address:t,module:n,name:r,typeParams:s}=typeof e=="string"?Fe(e):e;return`${t}::${n}::${r}${s?.length>0?`<${s.map(i=>typeof i=="string"?i:H(i)).join(",")}>`:""}`}function S(e,t=!1){let n=e.toLowerCase();return!t&&n.startsWith("0x")&&(n=n.slice(2)),`0x${n.padStart(Xe*2,"0")}`}function fn(e,t=!1){return S(e,t)}function sf(e){return/^(0x|0X)?[a-fA-F0-9]+$/.test(e)&&e.length%2===0}function of(e){return/^(0x|0X)/.test(e)?(e.length-2)/2:e.length/2}var af=/^vector<(.+)>$/,cf=/^([^:]+)::([^:]+)::([^<]+)(<(.+)>)?/,Ne=class Ut{static parseFromStr(t,n=!1){if(t==="address")return{address:null};if(t==="bool")return{bool:null};if(t==="u8")return{u8:null};if(t==="u16")return{u16:null};if(t==="u32")return{u32:null};if(t==="u64")return{u64:null};if(t==="u128")return{u128:null};if(t==="u256")return{u256:null};if(t==="signer")return{signer:null};let r=t.match(af);if(r)return{vector:Ut.parseFromStr(r[1],n)};let s=t.match(cf);if(s)return{struct:{address:n?S(s[1]):s[1],module:s[2],name:s[3],typeParams:s[5]===void 0?[]:Ut.parseStructTypeArgs(s[5],n)}};throw new Error(`Encountered unexpected token when parsing type args for ${t}`)}static parseStructTypeArgs(t,n=!1){return un(t).map(r=>Ut.parseFromStr(r,n))}static tagToString(t){if("bool"in t)return"bool";if("u8"in t)return"u8";if("u16"in t)return"u16";if("u32"in t)return"u32";if("u64"in t)return"u64";if("u128"in t)return"u128";if("u256"in t)return"u256";if("address"in t)return"address";if("signer"in t)return"signer";if("vector"in t)return`vector<${Ut.tagToString(t.vector)}>`;if("struct"in t){let n=t.struct,r=n.typeParams.map(Ut.tagToString).join(", ");return`${n.address}::${n.module}::${n.name}${r?`<${r}>`:""}`}throw new Error("Invalid TypeTag")}};function uf(e){return u.u64({name:"unsafe_u64",...e}).transform({input:t=>t,output:t=>Number(t)})}function lf(e){return u.enum("Option",{None:null,Some:e})}var cs=new Int8Array(128).fill(-1);for(let e=0;e<16;e++)cs["0123456789abcdef".charCodeAt(e)]=e,cs["0123456789ABCDEF".charCodeAt(e)]=e;function as(e){return e<128?cs[e]:-1}function ff(e){if(!e)return null;let t=e.length>=2&&e[0]==="0"&&(e[1]==="x"||e[1]==="X")?2:0;if(e.length-t>Xe*2)return null;let n=new Uint8Array(Xe),r=Xe-1,s=e.length-1;for(;s>=t+1;s-=2){let i=as(e.charCodeAt(s)),o=as(e.charCodeAt(s-1));if(i<0||o<0)return null;n[r--]=o<<4|i}if(s===t){let i=as(e.charCodeAt(s));if(i<0)return null;n[r]=i}return n}var R=u.bytes(Xe).transform({input:e=>{if(typeof e=="string"){let n=ff(e);if(!n)throw new Error(`Invalid Sui address ${e}`);return n}let t=Te(e);if(!t||!Oe(S(t)))throw new Error(`Invalid Sui address ${t}`);return e},output:e=>`0x${Te(e)}`}),X=u.byteVector().transform({name:"ObjectDigest",input:e=>{let t=$e(e);if(t.length!==32)throw new Error("ObjectDigest must be 32 bytes");return t},output:e=>Ie(e)}),Be=u.struct("SuiObjectRef",{objectId:R,version:u.u64(),digest:X}),us=u.enum("SharedObjectMutability",{Immutable:null,Mutable:null,NonExclusiveWrite:null}),df=u.struct("SharedObjectRef",{objectId:R,initialSharedVersion:u.u64(),mutability:us}),ls=df.transform({name:"SharedObjectRef",validate:({mutable:e})=>u.bool().validate(e),input:({mutable:e,mutability:t,...n})=>({...n,mutability:{[t??(e?"Mutable":"Immutable")]:!0}}),output:({mutability:e,...t})=>e.$kind==="NonExclusiveWrite"?{...t,mutable:!1,mutability:"NonExclusiveWrite"}:{...t,mutable:e.$kind==="Mutable"}}),fs=u.enum("ObjectArg",{ImmOrOwnedObject:Be,SharedObject:ls,Receiving:Be}),Ye=u.enum("Owner",{AddressOwner:R,ObjectOwner:R,Shared:u.struct("Shared",{initialSharedVersion:u.u64()}),Immutable:null,ConsensusAddressOwner:u.struct("ConsensusAddressOwner",{startVersion:u.u64(),owner:R}),Party:u.struct("PartyOwner",{startVersion:u.u64(),permissions:u.struct("Party",{defaultPermissions:u.u64(),members:u.vector(u.struct("PartyMember",{address:R,permissions:u.u64()}))})})}),pf=u.enum("Reservation",{MaxAmountU64:u.u64()}),mf=u.enum("WithdrawalType",{Balance:u.lazy(()=>Me)}),hf=u.enum("WithdrawFrom",{Sender:null,Sponsor:null,SenderAllowance:u.struct("SenderAllowance",{funder:R,allowance:R})}),yf=u.struct("FundsWithdrawal",{reservation:pf,typeArg:mf,withdrawFrom:hf}),dn=u.byteVector().transform({input:e=>typeof e=="string"?B(e):e,output:e=>F(e)}),ds=u.enum("CallArg",{Pure:u.struct("Pure",{bytes:dn}),Object:fs,FundsWithdrawal:yf}),ps=u.enum("TypeTag",{bool:null,u8:null,u64:null,u128:null,address:null,signer:null,vector:u.lazy(()=>ps),struct:u.lazy(()=>Zn),u16:null,u32:null,u256:null}),Me=ps.transform({input:e=>typeof e=="string"?Ne.parseFromStr(e,!0):e,output:e=>Ne.tagToString(e)}),je=u.enum("Argument",{GasCoin:null,Input:u.u16(),Result:u.u16(),NestedResult:u.tuple([u.u16(),u.u16()])}),ms=u.struct("ProgrammableMoveCall",{package:R,module:u.string(),function:u.string(),typeArguments:u.vector(Me),arguments:u.vector(je)}),hs=u.enum("Command",{MoveCall:ms,TransferObjects:u.struct("TransferObjects",{objects:u.vector(je),address:je}),SplitCoins:u.struct("SplitCoins",{coin:je,amounts:u.vector(je)}),MergeCoins:u.struct("MergeCoins",{destination:je,sources:u.vector(je)}),Publish:u.struct("Publish",{modules:u.vector(dn),dependencies:u.vector(R)}),MakeMoveVec:u.struct("MakeMoveVec",{type:lf(Me).transform({input:e=>e===null?{None:!0}:{Some:e},output:e=>e.Some??null}),elements:u.vector(je)}),Upgrade:u.struct("Upgrade",{modules:u.vector(dn),dependencies:u.vector(R),package:R,ticket:je})}),pn=u.struct("ProgrammableTransaction",{inputs:u.vector(ds),commands:u.vector(hs)}),gf=u.struct("ValidDuring",{minEpoch:u.option(u.u64()),maxEpoch:u.option(u.u64()),minTimestamp:u.option(u.u64()),maxTimestamp:u.option(u.u64()),chain:X,nonce:u.u32()});function Yn(e){if(e.length===0)throw new Error("Allowed proposers must not be empty");return e}function ys(e){Yn(e);for(let t=1;t<e.length;t++)if(e[t]<=e[t-1])throw new Error("Allowed proposers must be strictly increasing");return e}var bf=u.vector(u.u32()).transform({input:ys,output:Yn}),Tf=u.struct("AllowedProposers",{epoch:u.u64(),proposers:bf}),vf=u.struct("Validity",{minEpoch:u.option(u.u64()),maxEpoch:u.option(u.u64()),minTimestamp:u.option(u.u64()),maxTimestamp:u.option(u.u64()),chain:X,nonce:u.u32(),allowedProposers:u.option(Tf)}),Qn=u.enum("TransactionExpiration",{None:null,Epoch:uf(),ValidDuring:gf,Validity:vf}),Zn=u.struct("StructTag",{address:R,module:u.string(),name:u.string(),typeParams:u.vector(ps)}),Kn=u.struct("GasData",{payment:u.vector(Be),owner:R,price:u.u64(),budget:u.u64()}),gs=u.enum("IntentScope",{TransactionData:null,TransactionEffects:null,CheckpointSummary:null,PersonalMessage:null}),bs=u.enum("IntentVersion",{V0:null}),Ts=u.enum("AppId",{Sui:null}),vs=u.struct("Intent",{scope:gs,version:bs,appId:Ts});function er(e){return u.struct(`IntentMessage<${e.name}>`,{intent:vs,value:e})}var ws=u.enum("CompressedSignature",{ED25519:u.bytes(64),Secp256k1:u.bytes(64),Secp256r1:u.bytes(64),ZkLogin:u.byteVector(),Passkey:u.byteVector(),MLDSA65:u.bytes(3309)}),Es=u.enum("PublicKey",{ED25519:u.bytes(32),Secp256k1:u.bytes(33),Secp256r1:u.bytes(33),ZkLogin:u.byteVector(),Passkey:u.bytes(33),MLDSA65:u.bytes(1952)}),ks=u.struct("MultiSigPkMap",{pubKey:Es,weight:u.u8()}),Ss=u.struct("MultiSigPublicKey",{pkMap:u.vector(ks),threshold:u.u16()}),Io=u.struct("MultiSig",{sigs:u.vector(ws),bitmap:u.u16(),multisigPk:Ss}),Oo=u.struct("PasskeyAuthenticator",{authenticatorData:u.byteVector(),clientDataJson:u.string(),userSignature:u.byteVector()}),Is=u.enum("MoveObjectType",{Other:Zn,GasCoin:null,StakedSui:null,Coin:Me,SuiBalanceAccumulatorField:null,BalanceAccumulatorField:Me}),Os=u.struct("TypeOrigin",{moduleName:u.string(),datatypeName:u.string(),package:R}),Ns=u.struct("UpgradeInfo",{upgradedId:R,upgradedVersion:u.u64()}),As=u.struct("MovePackage",{id:R,version:u.u64(),moduleMap:u.map(u.string(),u.byteVector()),typeOriginTable:u.vector(Os),linkageTable:u.map(R,Ns)}),Cs=u.struct("MoveObject",{type:Is,hasPublicTransfer:u.bool(),version:u.u64(),contents:u.byteVector()}),mn=u.enum("Data",{Move:Cs,Package:As}),No=u.struct("ObjectInner",{data:mn,owner:Ye,previousTransaction:X,storageRebate:u.u64()});var wf=u.enum("PackageUpgradeError",{UnableToFetchPackage:u.struct("UnableToFetchPackage",{packageId:R}),NotAPackage:u.struct("NotAPackage",{objectId:R}),IncompatibleUpgrade:null,DigestDoesNotMatch:u.struct("DigestDoesNotMatch",{digest:u.byteVector()}),UnknownUpgradePolicy:u.struct("UnknownUpgradePolicy",{policy:u.u8()}),PackageIDDoesNotMatch:u.struct("PackageIDDoesNotMatch",{packageId:R,ticketId:R})}),Ef=u.struct("ModuleId",{address:R,name:u.string()}),Ao=u.struct("MoveLocation",{module:Ef,function:u.u16(),instruction:u.u16(),functionName:u.option(u.string())}),kf=u.enum("CommandArgumentError",{TypeMismatch:null,InvalidBCSBytes:null,InvalidUsageOfPureArg:null,InvalidArgumentToPrivateEntryFunction:null,IndexOutOfBounds:u.struct("IndexOutOfBounds",{idx:u.u16()}),SecondaryIndexOutOfBounds:u.struct("SecondaryIndexOutOfBounds",{resultIdx:u.u16(),secondaryIdx:u.u16()}),InvalidResultArity:u.struct("InvalidResultArity",{resultIdx:u.u16()}),InvalidGasCoinUsage:null,InvalidValueUsage:null,InvalidObjectByValue:null,InvalidObjectByMutRef:null,SharedObjectOperationNotAllowed:null,InvalidArgumentArity:null,InvalidTransferObject:null,InvalidMakeMoveVecNonObjectArgument:null,ArgumentWithoutValue:null,CannotMoveBorrowedValue:null,CannotWriteToExtendedReference:null,InvalidReferenceArgument:null,InvalidTxContext:null}),Sf=u.enum("TypeArgumentError",{TypeNotFound:null,ConstraintNotSatisfied:null}),If=u.enum("ExecutionFailureStatus",{InsufficientGas:null,InvalidGasObject:null,InvariantViolation:null,FeatureNotYetSupported:null,MoveObjectTooBig:u.struct("MoveObjectTooBig",{objectSize:u.u64(),maxObjectSize:u.u64()}),MovePackageTooBig:u.struct("MovePackageTooBig",{objectSize:u.u64(),maxObjectSize:u.u64()}),CircularObjectOwnership:u.struct("CircularObjectOwnership",{object:R}),InsufficientCoinBalance:null,CoinBalanceOverflow:null,PublishErrorNonZeroAddress:null,SuiMoveVerificationError:null,MovePrimitiveRuntimeError:u.option(Ao),MoveAbort:u.struct("MoveAbort",{location:Ao,abortCode:u.u64()}),VMVerificationOrDeserializationError:null,VMInvariantViolation:null,FunctionNotFound:null,ArityMismatch:null,TypeArityMismatch:null,NonEntryFunctionInvoked:null,CommandArgumentError:u.struct("CommandArgumentError",{argIdx:u.u16(),kind:kf}),TypeArgumentError:u.struct("TypeArgumentError",{argumentIdx:u.u16(),kind:Sf}),UnusedValueWithoutDrop:u.struct("UnusedValueWithoutDrop",{resultIdx:u.u16(),secondaryIdx:u.u16()}),InvalidPublicFunctionReturnType:u.struct("InvalidPublicFunctionReturnType",{idx:u.u16()}),InvalidTransferObject:null,EffectsTooLarge:u.struct("EffectsTooLarge",{currentSize:u.u64(),maxSize:u.u64()}),PublishUpgradeMissingDependency:null,PublishUpgradeDependencyDowngrade:null,PackageUpgradeError:u.struct("PackageUpgradeError",{upgradeError:wf}),WrittenObjectsTooLarge:u.struct("WrittenObjectsTooLarge",{currentSize:u.u64(),maxSize:u.u64()}),CertificateDenied:null,SuiMoveVerificationTimedout:null,SharedObjectOperationNotAllowed:null,InputObjectDeleted:null,ExecutionCancelledDueToSharedObjectCongestion:u.struct("ExecutionCancelledDueToSharedObjectCongestion",{congestedObjects:u.vector(R)}),AddressDeniedForCoin:u.struct("AddressDeniedForCoin",{address:R,coinType:u.string()}),CoinTypeGlobalPause:u.struct("CoinTypeGlobalPause",{coinType:u.string()}),ExecutionCancelledDueToRandomnessUnavailable:null,MoveVectorElemTooBig:u.struct("MoveVectorElemTooBig",{valueSize:u.u64(),maxScaledSize:u.u64()}),MoveRawValueTooBig:u.struct("MoveRawValueTooBig",{valueSize:u.u64(),maxScaledSize:u.u64()}),InvalidLinkage:null,InsufficientFundsForWithdraw:null,NonExclusiveWriteInputObjectModified:u.struct("NonExclusiveWriteInputObjectModified",{id:R}),TransactionExpired:null}),nr=u.enum("ExecutionStatus",{Success:null,Failure:u.struct("Failure",{error:If,command:u.option(u.u64())})}),Co=u.struct("GasCostSummary",{computationCost:u.u64(),storageCost:u.u64(),storageRebate:u.u64(),nonRefundableStorageFee:u.u64()}),tr=u.struct("ObjectReferenceWithOwner",{reference:Be,owner:Ye}),Of=u.struct("TransactionEffectsV1",{status:nr,executedEpoch:u.u64(),gasUsed:Co,modifiedAtVersions:u.vector(u.struct("ModifiedAtVersion",{objectId:R,version:u.u64()})),sharedObjects:u.vector(Be),transactionDigest:X,created:u.vector(tr),mutated:u.vector(tr),unwrapped:u.vector(tr),deleted:u.vector(Be),unwrappedThenDeleted:u.vector(Be),wrapped:u.vector(Be),gasObject:tr,eventsDigest:u.option(X),dependencies:u.vector(X)}),_o=u.struct("VersionDigest",{version:u.u64(),digest:X}),Nf=u.enum("ObjectIn",{NotExist:null,Exist:u.struct("ObjectInExist",{version:u.u64(),digest:X,owner:Ye})}),Af=u.struct("AccumulatorAddress",{address:R,ty:Me}),Cf=u.enum("AccumulatorOperation",{Merge:null,Split:null}),_f=u.enum("AccumulatorValue",{Integer:u.u64(),IntegerTuple:u.struct("IntegerTuple",{first:u.u64(),second:u.u64()}),EventDigest:u.vector(u.struct("EventDigestEntry",{eventIndex:u.u64(),digest:X}))}),Rf=u.struct("AccumulatorWriteV1",{address:Af,operation:Cf,value:_f}),Df=u.enum("ObjectOut",{NotExist:null,ObjectWrite:u.struct("ObjectWrite",{digest:X,owner:Ye}),PackageWrite:_o,AccumulatorWriteV1:Rf}),xf=u.enum("IDOperation",{None:null,Created:null,Deleted:null}),jf=u.enum("UnchangedConsensusKind",{ReadOnlyRoot:_o,MutateConsensusStreamEnded:u.u64(),ReadConsensusStreamEnded:u.u64(),Cancelled:u.u64(),PerEpochConfig:null}),Bf=u.struct("TransactionEffectsV2",{status:nr,executedEpoch:u.u64(),gasUsed:Co,transactionDigest:X,gasObjectIndex:u.option(u.u32()),eventsDigest:u.option(X),dependencies:u.vector(X),lamportVersion:u.u64(),changedObjects:u.vector(u.struct("ChangedObject",{objectId:R,inputState:Nf,outputState:Df,idOperation:xf})),unchangedConsensusObjects:u.vector(u.struct("UnchangedConsensusObject",{objectId:R,kind:jf})),auxDataDigest:u.option(X)}),Ro=u.enum("TransactionEffects",{V1:Of,V2:Bf});var Do=u.struct("ChangeEpoch",{epoch:u.u64(),protocolVersion:u.u64(),storageCharge:u.u64(),computationCharge:u.u64(),storageRebate:u.u64(),nonRefundableStorageFee:u.u64(),epochStartTimestampMs:u.u64(),systemPackages:u.vector(u.struct("SystemPackage",{version:u.u64(),modules:u.vector(u.byteVector()),dependencies:u.vector(R)}))}),Mf=u.enum("GenesisObject",{RawObject:u.struct("RawObject",{data:mn,owner:Ye})}),Pf=u.struct("GenesisTransaction",{objects:u.vector(Mf)}),Uf=u.struct("ConsensusCommitPrologue",{epoch:u.u64(),round:u.u64(),commitTimestampMs:u.u64()}),Lf=u.struct("ConsensusCommitPrologueV2",{epoch:u.u64(),round:u.u64(),commitTimestampMs:u.u64(),consensusCommitDigest:X}),xo=u.enum("ConsensusDeterminedVersionAssignments",{CancelledTransactions:u.vector(u.struct("CancelledTransaction",{digest:X,assignments:u.vector(u.struct("VersionAssignment",{objectId:R,version:u.u64()}))})),CancelledTransactionsV2:u.vector(u.struct("CancelledTransactionV2",{digest:X,assignments:u.vector(u.struct("VersionAssignmentV2",{objectId:R,startVersion:u.u64(),version:u.u64()}))}))}),Vf=u.struct("ConsensusCommitPrologueV3",{epoch:u.u64(),round:u.u64(),subDagIndex:u.option(u.u64()),commitTimestampMs:u.u64(),consensusCommitDigest:X,consensusDeterminedVersionAssignments:xo}),$f=u.struct("ConsensusCommitPrologueV4",{epoch:u.u64(),round:u.u64(),subDagIndex:u.option(u.u64()),commitTimestampMs:u.u64(),consensusCommitDigest:X,consensusDeterminedVersionAssignments:xo,additionalStateDigest:X}),Ff=u.struct("ActiveJwk",{jwkId:u.struct("JwkId",{iss:u.string(),kid:u.string()}),jwk:u.struct("JWK",{kty:u.string(),e:u.string(),n:u.string(),alg:u.string()}),epoch:u.u64()}),Gf=u.struct("AuthenticatorStateUpdate",{epoch:u.u64(),round:u.u64(),newActiveJwks:u.vector(Ff),authenticatorObjectInitialSharedVersion:u.u64()}),zf=u.struct("RandomnessStateUpdate",{epoch:u.u64(),randomnessRound:u.u64(),randomBytes:u.byteVector(),randomnessObjectInitialSharedVersion:u.u64()}),Wf=u.struct("AuthenticatorStateExpire",{minEpoch:u.u64(),authenticatorObjectInitialSharedVersion:u.u64()}),Jf=u.enum("ExecutionTimeObservationKey",{MoveEntryPoint:u.struct("MoveEntryPoint",{package:R,module:u.string(),function:u.string(),typeArguments:u.vector(Me)}),TransferObjects:null,SplitCoins:null,MergeCoins:null,Publish:null,MakeMoveVec:null,Upgrade:null}),qf=u.enum("StoredExecutionTimeObservations",{V1:u.vector(u.struct("ExecutionTimeObservation",{key:Jf,observations:u.vector(u.struct("ValidatorExecutionTimeObservation",{validator:u.byteVector(),duration:u.struct("Duration",{secs:u.u64(),nanos:u.u32()})}))}))}),Hf=u.struct("WriteAccumulatorStorageCost",{storageCost:u.u64()}),Xf=u.enum("EndOfEpochTransactionKind",{ChangeEpoch:Do,AuthenticatorStateCreate:null,AuthenticatorStateExpire:Wf,RandomnessStateCreate:null,DenyListStateCreate:null,BridgeStateCreate:X,BridgeCommitteeInit:u.u64(),StoreExecutionTimeObservations:qf,AccumulatorRootCreate:null,CoinRegistryCreate:null,DisplayRegistryCreate:null,AddressAliasStateCreate:null,WriteAccumulatorStorageCost:Hf,ForwardingAddressRegistryCreate:null}),_s=u.enum("TransactionKind",{ProgrammableTransaction:pn,ChangeEpoch:Do,Genesis:Pf,ConsensusCommitPrologue:Uf,AuthenticatorStateUpdate:Gf,EndOfEpochTransaction:u.vector(Xf),RandomnessStateUpdate:zf,ConsensusCommitPrologueV2:Lf,ConsensusCommitPrologueV3:Vf,ConsensusCommitPrologueV4:$f,ProgrammableSystemTransaction:pn}),Rs=u.struct("TransactionDataV1",{kind:_s,sender:R,gasData:Kn,expiration:Qn}),Ds=u.enum("TransactionData",{V1:Rs}),xs=u.struct("SenderSignedTransaction",{intentMessage:er(Ds),txSignatures:u.vector(dn)}),jo=u.vector(xs,{name:"SenderSignedData"});function Lt(e){switch(e){case"u8":return u.u8();case"u16":return u.u16();case"u32":return u.u32();case"u64":return u.u64();case"u128":return u.u128();case"u256":return u.u256();case"bool":return u.bool();case"string":return u.string();case"id":case"address":return R}let t=e.match(/^(vector|option)<(.+)>$/);if(t){let[n,r]=t.slice(1);return n==="vector"?u.vector(Lt(r)):u.option(Lt(r))}throw new Error(`Invalid Pure type name: ${e}`)}var I={...u,U8:u.u8(),U16:u.u16(),U32:u.u32(),U64:u.u64(),U128:u.u128(),U256:u.u256(),ULEB128:u.uleb128(),Bool:u.bool(),String:u.string(),Address:R,AppId:Ts,Argument:je,CallArg:ds,Command:hs,CompressedSignature:ws,Data:mn,GasData:Kn,Intent:vs,IntentMessage:er,IntentScope:gs,IntentVersion:bs,MoveObject:Cs,MoveObjectType:Is,MovePackage:As,MultiSig:Io,MultiSigPkMap:ks,MultiSigPublicKey:Ss,Object:No,ObjectArg:fs,ObjectDigest:X,Owner:Ye,PasskeyAuthenticator:Oo,ProgrammableMoveCall:ms,ProgrammableTransaction:pn,PublicKey:Es,SenderSignedData:jo,SenderSignedTransaction:xs,SharedObjectMutability:us,SharedObjectRef:ls,StructTag:Zn,SuiObjectRef:Be,TransactionData:Ds,TransactionDataV1:Rs,TransactionEffects:Ro,TransactionExpiration:Qn,TransactionKind:_s,TypeOrigin:Os,TypeTag:Me,UpgradeInfo:Ns};var Qb=BigInt(1e9),rr="0x0000000000000000000000000000000000000000000000000000000000000001",sr="0x0000000000000000000000000000000000000000000000000000000000000002";var Bo="0x0000000000000000000000000000000000000000000000000000000000000006";var Vt=`${sr}::sui::SUI`,js="0x0000000000000000000000000000000000000000000000000000000000000005",Mo="0x0000000000000000000000000000000000000000000000000000000000000008";var Po="0x0000000000000000000000000000000000000000000000000000000000000403",Uo="0xffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff";var Yf=new Intl.PluralRules("en-US",{type:"ordinal"}),Qf=new Map([["one","st"],["two","nd"],["few","rd"],["other","th"]]);function Zf(e){return`${e}${Qf.get(Yf.select(e))}`}function $t(e,t){e?.cancel(t).catch(()=>{})}function Ms(e){let{command:t,location:n,abortCode:r,cleverError:s}=e,i=[];if(t!=null?i.push(`MoveAbort in ${Zf(t+1)} command`):i.push("MoveAbort"),s?.constantName){let o=s.value?`'${s.constantName}': ${s.value}`:`'${s.constantName}'`;i.push(o)}else i.push(`abort code: ${r}`);if(n?.package&&n?.module){let o=[`in '${[n.package.startsWith("0x")?n.package:`0x${n.package}`,n.module,n.functionName].filter(Boolean).join("::")}'`];s?.lineNumber!=null?o.push(`(line ${s.lineNumber})`):n.instruction!=null&&o.push(`(instruction ${n.instruction})`),i.push(o.join(" "))}return i.join(", ")}var Lo=I.struct("MinimalEffectsWithError",{status:nr}),sT=I.enum("MinimalTransactionEffectsWithError",{V1:Lo,V2:Lo}),Kf=I.enum("MinimalExecutionStatusNoError",{Success:null,Failed:null}),Vo=I.struct("MinimalEffectsNoError",{status:Kf}),iT=I.enum("MinimalTransactionEffectsNoError",{V1:Vo,V2:Vo});function ye(e,t){return t!=null&&typeof t!="boolean"?`${e}(${JSON.stringify(t,(n,r)=>typeof r=="bigint"?r.toString():r)})`:e}var ed={InvalidBCSBytes:"InvalidBcsBytes",InvalidUsageOfPureArg:"InvalidUsageOfPureArgument",SharedObjectOperationNotAllowed:"ConsensusObjectOperationNotAllowed",PackageIDDoesNotMatch:"PackageIdDoesNotMatch"};function $o(e){return ed[e]??e}function Fo(e){let t=e.error,n=e.command!=null?Number(e.command):void 0;switch(t.$kind){case"MoveAbort":{let{location:r,abortCode:s}=t.MoveAbort,i={package:r.module.address,module:r.module.name,functionName:r.functionName??void 0,instruction:r.instruction};return{$kind:"MoveAbort",message:Ms({command:n,location:i,abortCode:String(s)}),command:n,MoveAbort:{abortCode:String(s),location:i}}}case"MoveObjectTooBig":return{$kind:"SizeError",message:ye("MoveObjectTooBig",t.MoveObjectTooBig),command:n,SizeError:{name:"ObjectTooBig",size:Number(t.MoveObjectTooBig.objectSize),maxSize:Number(t.MoveObjectTooBig.maxObjectSize)}};case"MovePackageTooBig":return{$kind:"SizeError",message:ye("MovePackageTooBig",t.MovePackageTooBig),command:n,SizeError:{name:"PackageTooBig",size:Number(t.MovePackageTooBig.objectSize),maxSize:Number(t.MovePackageTooBig.maxObjectSize)}};case"EffectsTooLarge":return{$kind:"SizeError",message:ye("EffectsTooLarge",t.EffectsTooLarge),command:n,SizeError:{name:"EffectsTooLarge",size:Number(t.EffectsTooLarge.currentSize),maxSize:Number(t.EffectsTooLarge.maxSize)}};case"WrittenObjectsTooLarge":return{$kind:"SizeError",message:ye("WrittenObjectsTooLarge",t.WrittenObjectsTooLarge),command:n,SizeError:{name:"WrittenObjectsTooLarge",size:Number(t.WrittenObjectsTooLarge.currentSize),maxSize:Number(t.WrittenObjectsTooLarge.maxSize)}};case"MoveVectorElemTooBig":return{$kind:"SizeError",message:ye("MoveVectorElemTooBig",t.MoveVectorElemTooBig),command:n,SizeError:{name:"MoveVectorElemTooBig",size:Number(t.MoveVectorElemTooBig.valueSize),maxSize:Number(t.MoveVectorElemTooBig.maxScaledSize)}};case"MoveRawValueTooBig":return{$kind:"SizeError",message:ye("MoveRawValueTooBig",t.MoveRawValueTooBig),command:n,SizeError:{name:"MoveRawValueTooBig",size:Number(t.MoveRawValueTooBig.valueSize),maxSize:Number(t.MoveRawValueTooBig.maxScaledSize)}};case"CommandArgumentError":return{$kind:"CommandArgumentError",message:ye("CommandArgumentError",t.CommandArgumentError),command:n,CommandArgumentError:{argument:t.CommandArgumentError.argIdx,name:$o(t.CommandArgumentError.kind.$kind)}};case"TypeArgumentError":return{$kind:"TypeArgumentError",message:ye("TypeArgumentError",t.TypeArgumentError),command:n,TypeArgumentError:{typeArgument:t.TypeArgumentError.argumentIdx,name:t.TypeArgumentError.kind.$kind}};case"PackageUpgradeError":{let r=t.PackageUpgradeError.upgradeError;return{$kind:"PackageUpgradeError",message:ye("PackageUpgradeError",t.PackageUpgradeError),command:n,PackageUpgradeError:{name:$o(r.$kind),packageId:r.$kind==="UnableToFetchPackage"?r.UnableToFetchPackage.packageId:void 0,digest:r.$kind==="DigestDoesNotMatch"?F(r.DigestDoesNotMatch.digest):void 0}}}case"ExecutionCancelledDueToSharedObjectCongestion":return{$kind:"CongestedObjects",message:ye("ExecutionCancelledDueToSharedObjectCongestion",t.ExecutionCancelledDueToSharedObjectCongestion),command:n,CongestedObjects:{name:"ExecutionCanceledDueToConsensusObjectCongestion",objects:t.ExecutionCancelledDueToSharedObjectCongestion.congestedObjects}};case"AddressDeniedForCoin":return{$kind:"CoinDenyListError",message:ye("AddressDeniedForCoin",t.AddressDeniedForCoin),command:n,CoinDenyListError:{name:"AddressDeniedForCoin",address:t.AddressDeniedForCoin.address,coinType:t.AddressDeniedForCoin.coinType}};case"CoinTypeGlobalPause":return{$kind:"CoinDenyListError",message:ye("CoinTypeGlobalPause",t.CoinTypeGlobalPause),command:n,CoinDenyListError:{name:"CoinTypeGlobalPause",coinType:t.CoinTypeGlobalPause.coinType}};case"CircularObjectOwnership":return{$kind:"ObjectIdError",message:ye("CircularObjectOwnership",t.CircularObjectOwnership),command:n,ObjectIdError:{name:"CircularObjectOwnership",objectId:t.CircularObjectOwnership.object}};case"InvalidGasObject":return{$kind:"ObjectIdError",message:"InvalidGasObject",command:n,ObjectIdError:{name:"InvalidGasObject",objectId:""}};case"InputObjectDeleted":return{$kind:"ObjectIdError",message:"InputObjectDeleted",command:n,ObjectIdError:{name:"InputObjectDeleted",objectId:""}};case"InvalidTransferObject":return{$kind:"ObjectIdError",message:"InvalidTransferObject",command:n,ObjectIdError:{name:"InvalidTransferObject",objectId:""}};case"NonExclusiveWriteInputObjectModified":return{$kind:"Unknown",message:ye("NonExclusiveWriteInputObjectModified",t.NonExclusiveWriteInputObjectModified),command:n,Unknown:null};case"InsufficientGas":case"InvariantViolation":case"FeatureNotYetSupported":case"InsufficientCoinBalance":case"CoinBalanceOverflow":case"PublishErrorNonZeroAddress":case"SuiMoveVerificationError":case"MovePrimitiveRuntimeError":case"VMVerificationOrDeserializationError":case"VMInvariantViolation":case"FunctionNotFound":case"ArityMismatch":case"TypeArityMismatch":case"NonEntryFunctionInvoked":case"UnusedValueWithoutDrop":case"InvalidPublicFunctionReturnType":case"PublishUpgradeMissingDependency":case"PublishUpgradeDependencyDowngrade":case"CertificateDenied":case"SuiMoveVerificationTimedout":case"SharedObjectOperationNotAllowed":case"ExecutionCancelledDueToRandomnessUnavailable":case"InvalidLinkage":case"InsufficientFundsForWithdraw":case"TransactionExpired":return{$kind:"Unknown",message:t.$kind,command:n,Unknown:null};default:return{$kind:"Unknown",message:"Unknown error",command:n,Unknown:null}}}function Go(e){try{return I.TransactionData.parse(e).V1?.gasData.payment?.length===0}catch{return!1}}function zo(e){return e!=null&&S(e)===Uo}function Bs(e){return e?.$kind==="Party"?{$kind:"Unknown"}:e}function Wo(e){let t=I.TransactionEffects.parse(e);switch(t.$kind){case"V1":return td({bytes:e,effects:t.V1});case"V2":return nd({bytes:e,effects:t.V2});default:throw new Error(`Unknown transaction effects version: ${t.$kind}`)}}function td({bytes:e,effects:t}){let n=new Map(t.modifiedAtVersions.map(({objectId:p,version:h})=>[p,h])),r=new Map(t.sharedObjects.map(p=>[p.objectId,p])),s=(p,h)=>{let v=r.get(p.objectId);return{objectId:p.objectId,inputState:h.inputState,inputVersion:h.inputState==="Exists"?v?.version??n.get(p.objectId)??null:null,inputDigest:h.inputState==="Exists"?v?.digest??null:null,inputOwner:null,outputState:h.outputState,outputVersion:h.outputState==="DoesNotExist"?null:p.version,outputDigest:h.outputState==="DoesNotExist"?null:p.digest,outputOwner:h.outputOwner,idOperation:h.idOperation}},i=(p,h,v)=>p.map(({reference:E,owner:w})=>s(E,{inputState:h,outputState:"ObjectWrite",outputOwner:Bs(w),idOperation:v})),o=(p,h,v)=>p.map(E=>s(E,{inputState:h,outputState:"DoesNotExist",outputOwner:null,idOperation:v})),a=[...i(t.created,"DoesNotExist","Created"),...i(t.mutated,"Exists","None"),...i(t.unwrapped,"DoesNotExist","None"),...o(t.deleted,"Exists","Deleted"),...o(t.unwrappedThenDeleted,"DoesNotExist","Deleted"),...o(t.wrapped,"Exists","None")],c=t.gasObject.reference.objectId,l=a.find(p=>p.objectId===c)??null,f=new Set(a.map(p=>p.objectId)),d=t.modifiedAtVersions.reduce((p,{version:h})=>BigInt(h)>p?BigInt(h):p,0n);return{bcs:e,version:1,status:t.status.$kind==="Success"?{success:!0,error:null}:{success:!1,error:Fo(t.status.Failure)},gasUsed:t.gasUsed,transactionDigest:t.transactionDigest,gasObject:l,eventsDigest:t.eventsDigest,dependencies:t.dependencies,lamportVersion:(d+1n).toString(),changedObjects:a,unchangedConsensusObjects:t.sharedObjects.filter(p=>!f.has(p.objectId)).map(p=>({kind:"ReadOnlyRoot",objectId:p.objectId,version:p.version,digest:p.digest})),auxiliaryDataDigest:null}}function nd({bytes:e,effects:t}){let n=t.changedObjects.map(r=>({objectId:r.objectId,inputState:r.inputState.$kind==="Exist"?"Exists":"DoesNotExist",inputVersion:r.inputState.Exist?.version??null,inputDigest:r.inputState.Exist?.digest??null,inputOwner:Bs(r.inputState.Exist?.owner??null),outputState:r.outputState.$kind==="NotExist"?"DoesNotExist":r.outputState.$kind,outputVersion:r.outputState.$kind==="PackageWrite"?r.outputState.PackageWrite.version:r.outputState.$kind==="ObjectWrite"?t.lamportVersion:null,outputDigest:r.outputState.$kind==="PackageWrite"?r.outputState.PackageWrite.digest:r.outputState.$kind==="ObjectWrite"?r.outputState.ObjectWrite.digest:null,outputOwner:r.outputState.$kind==="ObjectWrite"?Bs(r.outputState.ObjectWrite.owner):null,idOperation:r.idOperation.$kind}));return{bcs:e,version:2,status:t.status.$kind==="Success"?{success:!0,error:null}:{success:!1,error:Fo(t.status.Failure)},gasUsed:t.gasUsed,transactionDigest:t.transactionDigest,gasObject:t.gasObjectIndex===null?null:n[t.gasObjectIndex]??null,eventsDigest:t.eventsDigest,dependencies:t.dependencies,lamportVersion:t.lamportVersion,changedObjects:n,unchangedConsensusObjects:t.unchangedConsensusObjects.map(({objectId:r,kind:s})=>{let i=s.$kind==="ReadOnlyRoot"?s.ReadOnlyRoot.version:s[s.$kind];return{kind:s.$kind,objectId:r,version:typeof i=="string"?i:null,digest:s.$kind==="ReadOnlyRoot"?s.ReadOnlyRoot.digest:null}}),auxiliaryDataDigest:t.auxDataDigest}}function rd(e){try{return new URL(e),!0}catch{return!1}}function Ps(e,t){if(!e.startsWith("/")&&!(/^https?:\/\//i.test(e)&&rd(e)))throw new Error(`${t} must be an absolute http(s) URL or a path starting with "/"`)}function Jo(e){try{return B(e)}catch{return null}}function qo(e){let t=S(e.address);if(!Oe(t))throw new Error(`Invalid Sui address: ${e.address}`);let n=e.checkAddressAliases??!0;if(e.transaction)return{intentScope:"TransactionData",message:e.transaction,address:t,checkAddressAliases:n};if(e.personalMessage===void 0)throw new Error("Pass the signed `personalMessage` or `transaction` to verify a signature");return{intentScope:"PersonalMessage",message:typeof e.personalMessage=="string"?new TextEncoder().encode(e.personalMessage):e.personalMessage,address:t,checkAddressAliases:n}}var Us="x-sui-client-protocol-version";var Ho=e=>{let t=e.split(/::|<|>|,/);for(let n of t)if(n.includes(Zr)&&!ft(n))return!1;return os(e)};var Xo="3.0.1";var sd="/",id={"Mvr-Source":`@mysten/sui@${Xo}`},hn=class extends He{constructor(e,t={}){super(e,{cause:t.cause}),this.name="MvrRequestError",this.reason=t.reason}},Qo=class{#n;#t;#r;#s;constructor({cache:e,url:t,pageSize:n=50,overrides:r}){this.#n=e,this.#t=t,this.#r=n,this.#s={packages:r?.packages,types:r?.types},od(this.#s)}get#o(){return this.#n.readSync(["#mvrPackageDataLoader",this.#t??""],()=>{let e=new Gn(async n=>{if(!this.#t)throw new Error(`MVR Api URL is not set for the current client (resolving ${n.join(", ")})`);let r=await this.#i(n);return n.map(s=>r[s]??new Error(`Failed to resolve package: ${s}`))}),t=this.#s?.packages;if(t)for(let[n,r]of Object.entries(t))e.prime(n,r);return e})}get#a(){return this.#n.readSync(["#mvrTypeDataLoader",this.#t??""],()=>{let e=new Gn(async n=>{if(!this.#t)throw new Error(`MVR Api URL is not set for the current client (resolving ${n.join(", ")})`);let r=await this.#c(n);return n.map(s=>r[s]??new Error(`Failed to resolve type: ${s}`))}),t=this.#s?.types;if(t)for(let[n,r]of Object.entries(t))e.prime(n,r);return e})}async#i(e){if(e.length===0)return{};let t=dt(e,this.#r),n={};return await Promise.all(t.map(async r=>{let s=await this.#e("/v1/resolution/bulk",{names:r});if(s?.resolution)for(let i of Object.keys(s?.resolution)){let o=s.resolution[i]?.package_id;o&&(n[i]=o)}})),n}async#c(e){if(e.length===0)return{};let t=dt(e,this.#r),n={};return await Promise.all(t.map(async r=>{let s=await this.#e("/v1/struct-definition/bulk",{types:r});if(s?.resolution)for(let i of Object.keys(s?.resolution)){let o=s.resolution[i]?.type_tag;o&&(n[i]=o)}})),n}async#e(e,t){if(!this.#t)throw new Error("MVR Api URL is not set for the current client");let n;try{n=await fetch(`${this.#t}${e}`,{method:"POST",headers:{"Content-Type":"application/json",...id},body:JSON.stringify(t)})}catch(r){throw new hn("MVR request failed",{cause:r,reason:"Unavailable"})}if(!n.ok)throw new hn(`Failed to resolve types: ${(await n.json().catch(()=>({})))?.message}`,{reason:Mt(n.status)});try{return await n.json()}catch(r){throw new hn("MVR response could not be read",{cause:r,reason:"Unavailable"})}}async resolvePackage({package:e,signal:t}){return t?.throwIfAborted(),ge(e)?{package:await yn(this.#o.load(e),t)}:{package:e}}async resolveType({type:e,signal:t}){if(t?.throwIfAborted(),!ge(e))return{type:e};let n=[...ir(e)],r=await yn(this.#a.loadMany(n),t),s={};for(let i=0;i<n.length;i++){let o=r[i];if(o instanceof Error)throw o;s[n[i]]=o}return{type:or(e,s)}}async resolve({types:e=[],packages:t=[],signal:n}){n?.throwIfAborted();let r=new Set;for(let f of e??[])ir(f,r);let s=[...r],[i,o]=await yn(Promise.all([s.length>0?this.#a.loadMany(s):[],t.length>0?this.#o.loadMany(t):[]]),n),a={...this.#s?.types};for(let[f,d]of s.entries()){let p=i[f];if(p instanceof Error)throw p;a[d]=p}let c={};for(let f of e??[])c[f]={type:or(f,a)};let l={};for(let[f,d]of(t??[]).entries()){let p=this.#s?.packages?.[d]??o[f];if(p instanceof Error)throw p;l[d]={package:p}}return{types:c,packages:l}}};function od(e){if(e?.packages)for(let[t,n]of Object.entries(e.packages)){if(!ft(t))throw new Error(`Invalid package name: ${t}`);if(!Oe(S(n)))throw new Error(`Invalid package ID: ${n}`)}if(e?.types)for(let[t,n]of Object.entries(e.types)){if(Fe(t).typeParams.length>0)throw new Error("Type overrides must be first-level only. If you want to supply generic types, just pass each type individually.");if(!Oe(Fe(n).address))throw new Error(`Invalid type: ${n}`)}}function ir(e,t=new Set){if(typeof e=="string"&&!ge(e))return t;if(typeof e=="string"&&e.startsWith("vector<")&&e.endsWith(">"))return ir(e.slice(7,-1),t);let n=Zo(e)?e:Fe(e);ge(n.address)&&t.add(`${n.address}::${n.module}::${n.name}`);for(let r of n.typeParams)ir(r,t);return t}function or(e,t){if(typeof e=="string"&&!e.includes("::"))return e;if(typeof e=="string"&&e.startsWith("vector<")&&e.endsWith(">"))return`vector<${or(e.slice(7,-1),t)}>`;let n=Zo(e)?e:Fe(e),r=t[`${n.address}::${n.module}::${n.name}`];return H({...n,address:r?r.split("::")[0]:n.address,typeParams:n.typeParams.map(s=>or(s,t))})}function ge(e){return e.includes(sd)||e.includes("@")||e.includes(".sui")}function yn(e,t){return t?t.aborted?Promise.reject(t.reason):new Promise((n,r)=>{let s=()=>r(t.reason);t.addEventListener("abort",s,{once:!0}),e.then(n,r).finally(()=>{t.removeEventListener("abort",s)})}):e}function Zo(e){return typeof e=="object"&&"address"in e&&"module"in e&&"name"in e&&"typeParams"in e}function Ko(e){let t=new Set,n=new Set;for(let r of e.commands)switch(r.$kind){case"MakeMoveVec":r.MakeMoveVec.type&&Yo([r.MakeMoveVec.type]).forEach(o=>{n.add(o)});break;case"MoveCall":let s=r.MoveCall,i=s.package.split("::")[0];if(ge(i)){if(!ft(i))throw new Error(`Invalid package name: ${i}`);t.add(i)}Yo(s.typeArguments??[]).forEach(o=>{n.add(o)});break;default:break}return{packages:[...t],types:[...n]}}function ea(e,t){for(let n of e.commands){if(n.MakeMoveVec?.type){if(!ge(n.MakeMoveVec.type))continue;if(!t.types[n.MakeMoveVec.type])throw new Error(`No resolution found for type: ${n.MakeMoveVec.type}`);n.MakeMoveVec.type=t.types[n.MakeMoveVec.type].type}let r=n.MoveCall;if(!r)continue;let s=r.package.split("::"),i=s[0];if(ge(i)&&!t.packages[i])throw new Error(`No address found for package: ${i}`);ge(i)&&(s[0]=t.packages[i].package,r.package=s.join("::"));let o=r.typeArguments;if(o){for(let a=0;a<o.length;a++)if(ge(o[a])){if(!t.types[o[a]])throw new Error(`No resolution found for type: ${o[a]}`);o[a]=t.types[o[a]].type}r.typeArguments=o}}}function Yo(e){let t=new Set;for(let n of e)if(ge(n)){if(!Ho(n))throw new Error(`Invalid type with names: ${n}`);t.add(n)}return t}var ad=50;function cr(e){return{descending:e.order?e.order==="descending":e.before!=null&&e.after==null,after:e.after??void 0,before:e.before??void 0,limit:e.limit??ad}}function ur(e){let t=e.startCheckpoint==null?void 0:ar(e.startCheckpoint,"startCheckpoint"),n=e.endCheckpoint==null?void 0:ar(e.endCheckpoint,"endCheckpoint");if(t!=null&&n!=null&&n<t)throw new Error("`endCheckpoint` must be greater than or equal to `startCheckpoint`");return{start:t,end:n}}function ar(e,t){if(!(typeof e=="bigint"?e>=0n&&e<=BigInt(Number.MAX_SAFE_INTEGER):typeof e=="number"?Number.isSafeInteger(e)&&e>=0:/^\d+$/.test(e)&&BigInt(e)<=BigInt(Number.MAX_SAFE_INTEGER)))throw new Error(`Invalid ${t} "${e}": expected a non-negative integer`);return BigInt(e)}async function lr(e,t,n){Vs(t);let r={};return t.sender!=null&&(r.sender=S(t.sender)),t.affectedAddress!=null&&(r.affectedAddress=S(t.affectedAddress)),t.affectedObject!=null&&(r.affectedObject=S(t.affectedObject)),t.function!=null&&(r.function=await Ls(e,t.function,n)),r}async function fr(e,t,n){$s(t);let r={};if(t.sender!=null&&(r.sender=S(t.sender)),t.emitModule!=null&&(r.emitModule=await Ls(e,t.emitModule,n)),t.eventType!=null){let s=t.eventType;s.split("::").length<=2?r.eventType=await Ls(e,s,n):r.eventType=(await e.resolveType({type:s,signal:n})).type}return r}function Vs(e){if(ta(e,["affectedAddress","affectedObject","function"],"A transaction"),e.function!=null){let[t,n,r,...s]=e.function.split("::");if(!t||s.length>0||n===""||r==="")throw new Error(`Invalid function filter "${e.function}": expected "package", "package::module", or "package::module::function"`)}}function $s(e){if(ta(e,["emitModule","eventType"],"An event"),e.emitModule!=null){let t=e.emitModule.split("::");if(t.length>2||t.some(n=>n===""))throw new Error(`Invalid emitModule filter "${e.emitModule}": expected "package" or "package::module"`)}if(e.eventType!=null&&e.eventType.split("::").some(t=>t===""))throw new Error(`Invalid eventType filter "${e.eventType}": expected "package", "package::module", or a fully qualified type name`)}async function Ls(e,t,n){let[r,...s]=t.split("::");return[S((await e.resolvePackage({package:r,signal:n})).package),...s].join("::")}function ta(e,t,n){let r=t.filter(s=>e[s]!=null);if(r.length>1)throw new Error(`${n} filter may specify at most one of ${t.join(", ")} (got ${r.join(", ")})`)}var Fs=Object.freeze(["0x2::address_alias"]);function na(e){let[t,...n]=e.split("::");if(!t||t.toLowerCase()==="0x"||!Oe(S(t))||n.length>2||!n.every(Xn))throw new Error(`Invalid restrictedMoveCalls entry "${e}": expected "package", "package::module" or "package::module::function"`);return[S(t),...n].join("::")}function ra(e){e.forEach(na)}function cd(e,t=Fs){let n=t.map(s=>({entry:s,prefix:na(s)})),r=[];return e.commands.forEach((s,i)=>{if(!s.MoveCall)return;let{package:o,module:a,function:c}=s.MoveCall,l=`${S(o)}::${a}::${c}`,f=n.find(({prefix:d})=>l===d||l.startsWith(`${d}::`));f&&r.push({index:i,target:l,matchedBy:f.entry})}),r}function Gs(e,t){let n=cd(e,t);if(n.length===0)return;let r=n.map(s=>`command ${s.index} calls ${s.target} (restricted by "${s.matchedBy}")`).join(", ");throw new Error(`Transaction has restricted Move calls: ${r}. To allow them, set \`restrictedMoveCalls\` on the client or in \`build()\`/\`toJSON()\` options (\`[]\` allows all).`)}function sa(e){return e instanceof Uint8Array||ArrayBuffer.isView(e)&&e.constructor.name==="Uint8Array"&&"BYTES_PER_ELEMENT"in e&&e.BYTES_PER_ELEMENT===1}var zs=e=>e?`"${e}" `:"";function gn(e,t=""){if(typeof e!="number")throw new TypeError(zs(t)+"expected number, got "+typeof e);if(!Number.isSafeInteger(e)||e<0)throw new RangeError(zs(t)+"expected integer >= 0, got "+e);return e}function Qe(e,t,n=""){if(sa(e)&&(t===void 0||e.length===t))return e;t!==void 0&&gn(t,"length");let r=sa(e),s=t!==void 0?` of length ${t}`:"",i=r?`length=${e.length}`:`type=${typeof e}`,o=zs(n)+"expected Uint8Array"+s+", got "+i;throw r?new RangeError(o):new TypeError(o)}function Ws(e){return Uint8Array.from(Qe(e))}var ud=(e,t)=>{if(e===null||typeof e!="object"||Array.isArray(e))throw new TypeError((t==="object"?"":`"${t}" `)+"expected object, got type="+typeof e)},ia=(e,t)=>{ud(e,t);let n=Object.getPrototypeOf(e);if(n!==Object.prototype&&n!==null)throw new TypeError(`"${t}" expected plain object`);if(Object.hasOwn(e,"__proto__"))throw new TypeError(`"${t}.__proto__" is not allowed`)};function Js(e,t=!0){if(e.destroyed)throw new Error("hash was destroyed");if(t&&e.finished)throw new Error("digest() was already called")}function oa(e,t){Qe(e,void 0,"output");let n=t.outputLen;if(!(e.length>=n))throw new RangeError('"output" expected length >= '+n)}function bn(e){return new Uint32Array(e.buffer,e.byteOffset,Math.floor(e.byteLength/4))}function dr(...e){for(let t=0;t<e.length;t++)e[t].fill(0)}var aa=new Uint8Array(new Uint32Array([287454020]).buffer)[0]===68;function ca(e){return e<<24&4278190080|e<<8&16711680|e>>>8&65280|e>>>24&255}var Ge=aa?e=>e:e=>ca(e)>>>0;function ld(e){for(let t=0;t<e.length;t++)e[t]=ca(e[t]);return e}var kt=aa?e=>e:ld;function qs(e,t,n="opts"){return ia(e,"defaults"),t!==void 0&&ia(t,n),Object.assign(Object.create(null),e,t)}function ua(e,t={}){if(typeof e!="function")throw new TypeError('"hashCons" expected function, got type='+typeof e);t=qs({},t,"info");let n=(s,i)=>e(i).update(s).digest(),r=e(void 0);return n.outputLen=r.outputLen,n.blockLen=r.blockLen,n.canXOF=r.canXOF,n.create=s=>e(s),Object.assign(n,t),Object.freeze(n)}var la=Uint8Array.from([0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,14,10,4,8,9,15,13,6,1,12,0,2,11,7,5,3,11,8,12,0,5,2,15,13,10,14,3,6,7,1,9,4,7,9,3,1,13,12,11,14,2,6,5,10,4,0,15,8,9,0,5,7,2,4,10,15,14,1,11,12,6,8,3,13,2,12,6,10,0,11,8,3,4,13,7,5,15,14,1,9,12,5,1,15,14,13,4,10,0,7,6,3,9,2,8,11,13,11,7,14,12,1,3,9,5,0,15,4,8,6,2,10,6,15,14,9,11,3,0,8,12,2,13,7,1,4,10,5,10,2,8,4,7,6,1,5,15,11,9,14,3,12,13,0,0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,14,10,4,8,9,15,13,6,1,12,0,2,11,7,5,3,11,8,12,0,5,2,15,13,10,14,3,6,7,1,9,4,7,9,3,1,13,12,11,14,2,6,5,10,4,0,15,8,9,0,5,7,2,4,10,15,14,1,11,12,6,8,3,13,2,12,6,10,0,11,8,3,4,13,7,5,15,14,1,9]);var fa=e=>e/2**32|0,da=e=>e>>>0;var Hs=(e,t,n)=>e>>>n|t<<32-n,Xs=(e,t,n)=>e<<32-n|t>>>n,pa=(e,t,n)=>e<<64-n|t>>>n-32,ma=(e,t,n)=>e>>>n-32|t<<64-n,ha=(e,t)=>t,ya=(e,t)=>e;function Ys(e,t,n,r){let s=(t>>>0)+(r>>>0);return{h:e+n+(s/2**32|0)|0,l:s|0}}var Qs=(e,t,n)=>(e>>>0)+(t>>>0)+(n>>>0),Zs=(e,t,n,r)=>t+n+r+(e/2**32|0)|0;var oe=Uint32Array.from([4089235720,1779033703,2227873595,3144134277,4271175723,1013904242,1595750129,2773480762,2917565137,1359893119,725511199,2600822924,4215389547,528734635,327033209,1541459225]),T=new Uint32Array(32);function pt(e,t,n,r,s,i){let o=s[i],a=s[i+1],c=T[2*e],l=T[2*e+1],f=T[2*t],d=T[2*t+1],p=T[2*n],h=T[2*n+1],v=T[2*r],E=T[2*r+1],w=Qs(c,f,o);l=Zs(w,l,d,a),c=w|0;let k=E^l,D=v^c;E=ha(k,D),v=ya(k,D),{h,l:p}=Ys(h,p,E,v),k=d^h,D=f^p,d=Hs(k,D,24),f=Xs(k,D,24),T[2*e]=c,T[2*e+1]=l,T[2*t]=f,T[2*t+1]=d,T[2*n]=p,T[2*n+1]=h,T[2*r]=v,T[2*r+1]=E}function mt(e,t,n,r,s,i){let o=s[i],a=s[i+1],c=T[2*e],l=T[2*e+1],f=T[2*t],d=T[2*t+1],p=T[2*n],h=T[2*n+1],v=T[2*r],E=T[2*r+1],w=Qs(c,f,o);l=Zs(w,l,d,a),c=w|0;let k=E^l,D=v^c;E=Hs(k,D,16),v=Xs(k,D,16),{h,l:p}=Ys(h,p,E,v),k=d^h,D=f^p,d=pa(k,D,63),f=ma(k,D,63),T[2*e]=c,T[2*e+1]=l,T[2*t]=f,T[2*t+1]=d,T[2*n]=p,T[2*n+1]=h,T[2*r]=v,T[2*r+1]=E}function dd(e,t={},n,r,s){if(gn(n),e<=0||e>n)throw new Error('"dkLen" must be 1..'+n+", got "+e);let{key:i,salt:o,personalization:a}=t;if(i!==void 0&&(i.length<1||i.length>n))throw new Error('"key" expected to be undefined or of length=1..'+n);o!==void 0&&Qe(o,r,"salt"),a!==void 0&&Qe(a,s,"personalization")}var Ks=class{buffer;buffer32;finished=!1;destroyed=!1;length=0;pos=0;blockLen;outputLen;canXOF=!1;constructor(t,n){gn(t),gn(n),this.blockLen=t,this.outputLen=n,this.buffer=new Uint8Array(t),this.buffer32=bn(this.buffer)}update(t){Js(this),Qe(t);let{blockLen:n,buffer:r,buffer32:s}=this,i=t.length,o=t.byteOffset,a=t.buffer;for(let c=0;c<i;){this.pos===n&&(kt(s),this.compress(s,0,!1),kt(s),this.pos=0);let l=Math.min(n-this.pos,i-c),f=o+c;if(l===n&&!(f%4)&&c+l<i){let d=new Uint32Array(a,f,Math.floor((i-c)/4));kt(d);for(let p=0;c+n<i;p+=s.length,c+=n)this.length+=n,this.compress(d,p,!1);kt(d);continue}r.set(c===0&&l===i?t:t.subarray(c,c+l),this.pos),this.pos+=l,this.length+=l,c+=l}return this}digestInto(t){if(Js(this),oa(t,this),t.byteOffset&3)throw new RangeError('"output" expected 4-byte aligned byteOffset, got '+t.byteOffset);let{pos:n,buffer32:r}=this;this.finished=!0,this.buffer.fill(0,n),kt(r),this.compress(r,0,!0),kt(r);let s=this.get(),i=t===this.buffer?r:bn(t),o=Math.floor(this.outputLen/4);for(let f=0;f<o;f++)i[f]=Ge(s[f]);let a=this.outputLen%4;if(!a)return;let c=o*4,l=s[o];for(let f=0;f<a;f++)t[c+f]=l>>>8*f}digest(){let{buffer:t,outputLen:n}=this;this.digestInto(t);let r=t.slice(0,n);return this.destroy(),r}_cloneInto(t){let{buffer:n,length:r,finished:s,destroyed:i,outputLen:o,pos:a}=this;return t||=new this.constructor({dkLen:o}),t.set(...this.get()),t.buffer.set(n),t.destroyed=i,t.finished=s,t.length=r,t.pos=a,t.outputLen=o,t}clone(){return this._cloneInto()}},ei=class extends Ks{v0l=oe[0]|0;v0h=oe[1]|0;v1l=oe[2]|0;v1h=oe[3]|0;v2l=oe[4]|0;v2h=oe[5]|0;v3l=oe[6]|0;v3h=oe[7]|0;v4l=oe[8]|0;v4h=oe[9]|0;v5l=oe[10]|0;v5h=oe[11]|0;v6l=oe[12]|0;v6h=oe[13]|0;v7l=oe[14]|0;v7h=oe[15]|0;constructor(t={}){t=qs({},t);let n=t.dkLen===void 0?64:t.dkLen;super(128,n),dd(n,t,64,16,16);let{key:r,personalization:s,salt:i}=t,o=0;if(r!==void 0&&(Qe(r,void 0,"key"),o=r.length),this.v0l^=this.outputLen|o<<8|65536|1<<24,i!==void 0){Qe(i,void 0,"salt");let a=bn(Ws(i));this.v4l^=Ge(a[0]),this.v4h^=Ge(a[1]),this.v5l^=Ge(a[2]),this.v5h^=Ge(a[3])}if(s!==void 0){Qe(s,void 0,"personalization");let a=bn(Ws(s));this.v6l^=Ge(a[0]),this.v6h^=Ge(a[1]),this.v7l^=Ge(a[2]),this.v7h^=Ge(a[3])}if(r!==void 0){let a=new Uint8Array(this.blockLen);a.set(r),this.update(a),dr(a)}}get(){let{v0l:t,v0h:n,v1l:r,v1h:s,v2l:i,v2h:o,v3l:a,v3h:c,v4l:l,v4h:f,v5l:d,v5h:p,v6l:h,v6h:v,v7l:E,v7h:w}=this;return[t,n,r,s,i,o,a,c,l,f,d,p,h,v,E,w]}set(t,n,r,s,i,o,a,c,l,f,d,p,h,v,E,w){this.v0l=t|0,this.v0h=n|0,this.v1l=r|0,this.v1h=s|0,this.v2l=i|0,this.v2h=o|0,this.v3l=a|0,this.v3h=c|0,this.v4l=l|0,this.v4h=f|0,this.v5l=d|0,this.v5h=p|0,this.v6l=h|0,this.v6h=v|0,this.v7l=E|0,this.v7h=w|0}compress(t,n,r){let{v0l:s,v0h:i,v1l:o,v1h:a,v2l:c,v2h:l,v3l:f,v3h:d,v4l:p,v4h:h,v5l:v,v5h:E,v6l:w,v6h:k,v7l:D,v7h:re}=this;T[0]=s,T[1]=i,T[2]=o,T[3]=a,T[4]=c,T[5]=l,T[6]=f,T[7]=d,T[8]=p,T[9]=h,T[10]=v,T[11]=E,T[12]=w,T[13]=k,T[14]=D,T[15]=re,T.set(oe,16);let he=da(this.length),jt=fa(this.length);T[24]=oe[8]^he,T[25]=oe[9]^jt,r&&(T[28]=~T[28],T[29]=~T[29]);let V=0,se=la;for(let sn=0;sn<12;sn++)pt(0,4,8,12,t,n+2*se[V++]),mt(0,4,8,12,t,n+2*se[V++]),pt(1,5,9,13,t,n+2*se[V++]),mt(1,5,9,13,t,n+2*se[V++]),pt(2,6,10,14,t,n+2*se[V++]),mt(2,6,10,14,t,n+2*se[V++]),pt(3,7,11,15,t,n+2*se[V++]),mt(3,7,11,15,t,n+2*se[V++]),pt(0,5,10,15,t,n+2*se[V++]),mt(0,5,10,15,t,n+2*se[V++]),pt(1,6,11,12,t,n+2*se[V++]),mt(1,6,11,12,t,n+2*se[V++]),pt(2,7,8,13,t,n+2*se[V++]),mt(2,7,8,13,t,n+2*se[V++]),pt(3,4,9,14,t,n+2*se[V++]),mt(3,4,9,14,t,n+2*se[V++]);this.v0l^=T[0]^T[16],this.v0h^=T[1]^T[17],this.v1l^=T[2]^T[18],this.v1h^=T[3]^T[19],this.v2l^=T[4]^T[20],this.v2h^=T[5]^T[21],this.v3l^=T[6]^T[22],this.v3h^=T[7]^T[23],this.v4l^=T[8]^T[24],this.v4h^=T[9]^T[25],this.v5l^=T[10]^T[26],this.v5h^=T[11]^T[27],this.v6l^=T[12]^T[28],this.v6h^=T[13]^T[29],this.v7l^=T[14]^T[30],this.v7h^=T[15]^T[31],dr(T)}destroy(){this.destroyed=!0,dr(this.buffer32),this.set(0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0)}},Ft=ua(e=>new ei(e));function Gt(e,t,n){let r=I.Address.serialize(e).toBytes(),s=I.TypeTag.serialize(t).toBytes(),i=I.u64().serialize(n.length).toBytes(),o=Ft.create({dkLen:32});return o.update(new Uint8Array([240])),o.update(r),o.update(i),o.update(n),o.update(s),`0x${Te(o.digest().slice(0,32))}`}function ga(e,t,n){return Gt(e,`0x2::derived_object::DerivedObjectKey<${typeof t=="string"?t:Ne.tagToString(t)}>`,n)}var j=class extends He{constructor(e,t,n){super(t,n),this.name="SuiStreamError",this.code=e}},zt=class extends Error{constructor(e="Live feed ended"){super(e),this.name="StreamDisconnected"}};function ba(e){if(!(e.family==="checkpoints"||!e.options.filter))try{e.family==="transactions"?Vs(e.options.filter):$s(e.options.filter)}catch(t){throw new j("InvalidOptions",t.message,{cause:t})}}var pd=u.struct("StreamPosition",{kind:u.enum("StreamPositionKind",{Item:null,Boundary:null,Progress:null}),cursor:u.option(u.byteVector()),checkpoint:u.option(u.u64()),transactionIndex:u.option(u.u64()),eventIndex:u.option(u.u32()),itemId:u.option(u.string()),nextUncovered:u.option(u.u64())}),ti=e=>e===null?null:BigInt(e),va=pd.transform({input:e=>({...e,kind:{[e.kind]:!0}}),output:e=>({kind:e.kind.$kind,cursor:e.cursor===null?null:Uint8Array.from(e.cursor),checkpoint:ti(e.checkpoint),transactionIndex:ti(e.transactionIndex),eventIndex:e.eventIndex,itemId:e.itemId,nextUncovered:ti(e.nextUncovered)})}),si={cursor:null,checkpoint:null,transactionIndex:null,eventIndex:null,itemId:null,nextUncovered:null};function pr(e,t={}){return{...si,...t,kind:"Item",checkpoint:e}}function Tn(e,t={}){let n={...si,...t,kind:"Boundary",checkpoint:e};return t.transactionIndex||t.eventIndex?n:{...n,cursor:null,transactionIndex:null,eventIndex:null}}function mr(e){return{...si,kind:"Progress",cursor:e}}function hr(e){return e.kind==="Item"||e.transactionIndex!==null}function wa(e,t){if(!(e.checkpoint===null||t.checkpoint===null)){if(e.checkpoint!==t.checkpoint)return ni(e.checkpoint,t.checkpoint);if(e.kind==="Boundary"&&t.kind==="Boundary")return ri(e,t);if(e.kind==="Boundary")return Ta(e,t);if(t.kind==="Boundary"){let n=Ta(t,e);return n&&-n}return e.itemId!==null||t.itemId!==null?e.itemId===t.itemId?0:void 0:ri(e,t)}}function ni(e,t){return e===t?0:e<t?-1:1}function ri(e,t){return ni(e.transactionIndex??0n,t.transactionIndex??0n)||ni(BigInt(e.eventIndex??0),BigInt(t.eventIndex??0))}function Ta(e,t){if(e.transactionIndex===null)return-1;if(t.transactionIndex!==null)return ri(e,t)<=0?-1:1}function ii(e,t){if(e.nextUncovered!==null)return e.nextUncovered;let{kind:n,checkpoint:r}=e;return r===null?null:n==="Item"&&t==="checkpoints"?r+1n:r}async function*Ea(e,t){let n=e.start,r=t.live==="fromTip";n&&(r||t.canResume?.(n)===!1)&&(yield*e.replay(void 0)),!e.committed&&n&&"checkpoint"in n&&(yield*e.baseline(Tn(n.checkpoint)));let s=Qr(e.signal),i;try{e.subscribing();let o=t.subscribe(e.start,s.controller.signal,()=>e.connected());if(i=e.openFeed(o),r&&n){let{position:a}=await i.first(),{checkpoint:c}=a;if(c===null)throw new j("Protocol","Live frame is missing its checkpoint");let l=t.family!=="checkpoints"&&hr(a)?c+1n:c,f=e.nextUncovered;if(f===null||f<l){o.readAhead?.(!0);try{yield*e.replay(l)}finally{o.readAhead?.(!1)}}}return yield*e.deliver(i)}finally{s.controller.abort(),s.dispose(),await i?.close()}}var ka="sui-stream:",Sa=u.enum("StreamToken",{V1:u.struct("StreamTokenV1",{transport:u.enum("StreamTransport",{grpc:null,graphql:null}),family:u.enum("StreamFamily",{checkpoints:null,transactions:null,events:null}),chain:u.string(),filter:u.bytes(32),order:u.enum("StreamOrder",{ascending:null,descending:null}),position:va})});function ci(e){let t={...e,transport:{[e.transport]:!0},family:{[e.family]:!0},order:{[e.order]:!0}};return ka+Sa.serialize({V1:t}).toBase64()}function Ia(e){let t;try{if(!e.startsWith(ka))throw new Error("missing prefix");let{V1:i}=Sa.parse(B(e.slice(11)));t={transport:i.transport.$kind,family:i.family.$kind,chain:i.chain,filter:Uint8Array.from(i.filter),order:i.order.$kind,position:i.position}}catch(i){throw oi(i)}if(ci(t)!==e)throw oi();let{kind:n,checkpoint:r,cursor:s}=t.position;if(n==="Progress"?r!==null||!s:r===null)throw oi();return t}function Wt(e,t){return e.length===t.length&&e.every((n,r)=>n===t[r])}function yr(e){return Ft(new TextEncoder().encode(ai(e)),{dkLen:32})}function ai(e){return e===void 0?"null":typeof e=="bigint"?JSON.stringify(e.toString()):Array.isArray(e)?`[${e.map(ai).join(",")}]`:e&&typeof e=="object"?`{${Object.entries(e).filter(([,t])=>t!==void 0).sort(([t],[n])=>t<n?-1:t>n?1:0).map(([t,n])=>`${JSON.stringify(t)}:${ai(n)}`).join(",")}}`:JSON.stringify(e)}function oi(e){return new j("InvalidToken","Invalid or unsupported stream resume token",{cause:e})}function ui(e,t,n,r){let s=n==="ascending",i={range:{},order:n};if(e&&"checkpoint"in e)s?i.range.start=e.checkpoint:i.range.end=e.checkpoint+1n;else if(e){let{checkpoint:o,cursor:a}=e.position,c=r==="checkpoints"&&e.position.kind==="Item",l=!c&&hr(e.position);a&&(o===null||l)&&(s?i.after=a:i.before=a),o!==null&&(s?i.range.start=c?o+1n:o:i.range.end=l?o+1n:o)}return t!==void 0&&(s?i.range.end=t:i.range.start=t+1n),i}async function*Na(e,t){let{order:n,end:r,signal:s}=t,i=n==="ascending",o={...ui(t.start,r,n,e.family),signal:s},a=!t.start||"checkpoint"in t.start||t.start.position.checkpoint!==null;for(;;){let c=e.fetchPage({...o,range:{...o.range}}),l=!0,f;try{let E=await c.next();for(;!E.done;E=await c.next()){let{position:w,item:k}=E.value;if(a=w.checkpoint!==null,k===void 0){yield{$kind:"Progress",position:w};continue}l=!1,yield{$kind:"Item",position:w,item:k}}f=E.value}finally{await c.return?.()}if(f.notIndexed)return{complete:!1,retentionLimit:!1};let{more:d,cursor:p}=f.next;if(d){if(!p)throw Oa("Page has more items but no cursor");let E=i?o.after:o.before;if(E&&Wt(E,p))throw Oa("Pagination did not advance");let w=f.next.position??(l?mr(p):void 0);w&&(a=w.checkpoint!==null,yield{$kind:"Progress",position:w}),i?o.after=p:o.before=p;continue}if(!i)return r!==void 0&&(yield{$kind:"Progress",position:Tn(r+1n)}),{complete:!0,retentionLimit:r===void 0&&(f.retainedFrom??0n)>0n};let{covered:h}=f,v=md(h,o.range);return v!==void 0&&a&&(yield{$kind:"Progress",position:Tn(v)}),{complete:r===void 0||h===void 0||h>=r-1n,retentionLimit:!1}}}function md(e,{start:t,end:n}){let r=e===void 0?n:e+1n;if(r!==void 0)return n!==void 0&&r>n&&(r=n),t!==void 0&&r<t&&(r=t),r}function Oa(e){return new j("Protocol",e)}var li=1e3;function Ca(e,t){let n=e.start?.resumeToken!==void 0?Ia(e.start.resumeToken):void 0;if(n&&(n.transport!==t.transport||n.family!==t.family))throw Da();let r=e.order??n?.order??"ascending";if(n&&n.order!==r)throw new j("IncompatibleToken","A resume token cannot change traversal order");if(e.end&&e.end.checkpoint===void 0)throw new j("InvalidOptions","end must be a checkpoint");let s=e.follow??(r==="ascending"&&!e.end);if(s&&(r==="descending"||e.end))throw new j("InvalidOptions","Following requires ascending order without an end bound");if(!s&&r==="ascending"&&!e.start)throw new j("InvalidOptions","Ascending finite streams require a start");let i=e.pollInterval??li;if(!(i>0))throw new j("InvalidOptions","pollInterval must be a positive number");let o=Aa(e.start?.checkpoint,"start"),a=Aa(e.end?.checkpoint,"end");if(o!==void 0&&a!==void 0&&(r==="ascending"?o>a:o<a))throw new j("InvalidOptions","Stream start and end bounds are reversed");let c="checkpointBound";return a===void 0&&(c=r==="ascending"?"indexedTip":"genesis"),{mode:s?e.delivery==="poll"?"poll":"follow":"finite",order:r,pollInterval:i,token:n,start:n?{position:n.position}:o!==void 0?{checkpoint:o}:void 0,end:a,completion:c}}async function _a(e,t,n,r){let{token:s,order:i,mode:o}=e;if(s&&(s.chain!==t.chain||!Wt(s.filter,yr(t.filter))))throw Da();let a=o==="follow"&&n.live==="fromTip",c=!e.start&&!a,l=o==="finite"&&i==="ascending"&&e.end===void 0;if(!c&&!l)return e;let f=await r();return{...e,start:c?{checkpoint:i==="ascending"?f+1n:f}:e.start,end:l?f+1n:e.end}}function Ra(e,t){if(e.mode!=="finite"||!e.start)return!1;let{range:n}=ui(e.start,e.end,e.order,t);return n.start!==void 0&&n.end!==void 0&&n.start>=n.end}function Da(){return new j("IncompatibleToken","Resume token belongs to a different transport, chain, stream family or filter")}function Aa(e,t){if(e!==void 0)try{return ar(e,t)}catch(n){throw new j("InvalidOptions",n.message,{cause:n})}}var xa=class{#n;#t;#r;#s;#o;#a;#i;#c=null;#e;#h=!1;constructor(e){let{plan:t,adapter:n}=e;this.signal=e.signal,this.#n=t,this.#t=n,this.#r=e.frames??{},this.#s=e.status,this.#a=t.order==="ascending",this.#o={transport:n.transport,family:n.family,chain:e.identity.chain,filter:yr(e.identity.filter),order:t.order};let r=t.start;r&&"position"in r&&(this.#i=r.position),r&&this.#a&&(this.#c="checkpoint"in r?r.checkpoint:ii(r.position,n.family))}get start(){return this.#i?{position:this.#i}:this.#n.start}get committed(){return this.#i}get nextUncovered(){return this.#c}beginAttempt(){this.#e=this.#i}advancedThisAttempt(){return this.#i!==this.#e}subscribing(){this.#e=this.#i}async*replay(e){for(;!(yield*this.#p(e));)await vt(this.#n.pollInterval,this.signal)}async*baseline(e){yield*this.#l({$kind:"Progress",position:e})}connected(){this.#s.connected()}openFeed(e){return new hd(e,()=>this.connected())}async*deliver(e){this.#e=this.#i;for await(let t of e)this.#u(t)||(yield*this.#l(t));throw new zt}async*complete(){this.signal.throwIfAborted(),this.#r.completion&&(yield{$kind:"Complete",reason:this.#h?"retentionLimit":this.#n.completion,...this.#i&&{resumeToken:this.#d(this.#i)}})}async*#p(e){let t=Na(this.#t,{start:this.start,end:e,order:this.#n.order,signal:this.signal});try{for(;;){let n=await t.next();if(this.#s.connected(),n.done)return this.#h||=n.value.retentionLimit,n.value.complete;this.#u(n.value)||(yield*this.#l(n.value))}}finally{await t.return({complete:!1,retentionLimit:!1})}}#u({$kind:e,position:t}){let n=this.#i;if(t.checkpoint===null&&n?.checkpoint===null&&Wt(t.cursor,n.cursor))return!0;let r=this.#a?this.#c:null;if(e==="Progress"){let s=this.#m(t);return r!==null&&s!==null&&s<r||this.#f(t,n,!0)}return r!==null&&t.checkpoint!==null&&t.checkpoint<r||this.#f(t,n,!0)}async*#l(e){this.signal.throwIfAborted();let{position:t}=e,n=this.#a?this.#m(t):null;n!==null&&(this.#c===null||n>this.#c)&&(this.#c=n),this.#i=t,e.$kind==="Item"?yield{...this.#t.mapItem(e.item),resumeToken:this.#d(t)}:this.#r.progress&&(yield{$kind:"Progress",resumeToken:this.#d(t)})}#f(e,t,n){let r=t&&wa(e,t);if(r===void 0)return!1;let s=this.#a?r:-r;return s<0||n&&s===0}#m(e){return ii(e,this.#t.family)}#d(e){return ci({...this.#o,position:e})}},hd=class{#n;#t;#r;constructor(e,t){this.#n=e[Symbol.asyncIterator](),this.#t=t}async first(){if(this.#r??=await this.#s(),!this.#r)throw new zt("Live feed ended before its first event");return this.#r}async*[Symbol.asyncIterator](){let e=this.#r;this.#r=void 0,e&&(yield e);for(let t=await this.#s();t;t=await this.#s())yield t}async close(){await this.#n.return?.()}async#s(){let e=await this.#n.next();if(!e.done)return this.#t(),e.value}};var ja=class{#n;#t=!1;#r=!1;constructor(e){this.#n=e}get callbackFailed(){return this.#r}connecting(e){this.#t=!1,this.#s({$kind:"Connecting",attempt:e})}connected(){this.#t||(this.#t=!0,this.#s({$kind:"Connected"}))}retrying(e,t,n,r){this.#s({$kind:"Retrying",attempt:e,delay:t,reason:n,error:r})}#s(e){try{this.#n?.(e)}catch(t){throw this.#r=!0,t}}};var yd=10;function Ba(e,t){return $n(n=>gd(e,t(),n),e.signal)}async function*gd(e,t,n){let r=new ja(e.onStatus),s=Td(e.retry),i=Ca(e,t),o=0;async function a(p,h){let v=n.aborted||r.callbackFailed||p instanceof j?void 0:p instanceof zt?"Unavailable":p instanceof hn?p.reason:t.retryReason(p);if(!v)throw p;if(o=h?1:o+1,o>s.maxAttempts)throw p instanceof zt?new j("Disconnected","Live feed kept disconnecting without progress",{cause:p}):p;let E=s.delay(o);r.retrying(o,E,v,p),await vt(E,n),r.connecting(o)}async function c(p){for(;;)try{return await p()}catch(h){await a(h,!1)}}r.connecting(0);let l=await c(()=>t.initialize(n));if(!l.chain)throw new j("Protocol","Stream chain identity is missing");let f=await _a(i,l,t,async()=>l.indexedTip??await c(()=>t.indexedTip(n))),d=new xa({plan:f,identity:l,adapter:t,frames:e.frames,status:r,signal:n});if(o=0,Ra(f,t.family)){yield*d.complete();return}for(;;){d.beginAttempt();try{yield*bd(f,d,t);return}catch(p){await a(p,d.advancedThisAttempt())}}}async function*bd(e,t,n){switch(e.mode){case"finite":yield*t.replay(e.end),yield*t.complete();return;case"poll":for(;;)yield*t.replay(void 0),await vt(e.pollInterval,t.signal);case"follow":return yield*Ea(t,n)}}function Td(e={}){let t=fi(e.initialDelay??250,"retry.initialDelay"),n=fi(e.maxDelay??3e4,"retry.maxDelay");return{maxAttempts:fi(e.maxAttempts??yd,"retry.maxAttempts"),delay:r=>Math.min(n,t*2**Math.min(r-1,52))*(1-Math.random()/5)}}function fi(e,t){if(!(e>=0))throw new j("InvalidOptions",`${t} must not be negative`);return e}var vd="0xa",wd="0x2::address_alias::AliasKey",Ed=I.struct("AddressAliases",{id:I.Address,aliases:I.struct("VecSet<address>",{contents:I.vector(I.Address)})}),kd={mainnet:"https://mainnet.mvr.mystenlabs.com",testnet:"https://testnet.mvr.mystenlabs.com"},Ma=class extends Vn{constructor(e){super(e),this.core=this,this.restrictedMoveCalls=Object.freeze([...e.restrictedMoveCalls??Fs]),ra(this.restrictedMoveCalls),this.mvr=new Qo({cache:this.cache.scope("core.mvr"),url:e.mvr?.url??kd[this.network],pageSize:e.mvr?.pageSize,overrides:e.mvr?.overrides})}async getObject(e){let{objectId:t}=e,{objects:[n]}=await this.getObjects({objectIds:[t],signal:e.signal,include:e.include});if(n instanceof Error)throw n;return{object:n}}async verifyZkLoginSignature({bytes:e,intentScope:t,...n}){let r=B(e),{valid:s,reason:i}=await this.verifySignature({...n,...t==="TransactionData"?{transaction:r}:{personalMessage:r}});return{success:s,errors:i?[i]:[]}}streamCheckpoints(e={}){return this.#n({family:"checkpoints",options:e})}streamTransactions(e={}){return this.#n({family:"transactions",options:e})}streamEvents(e={}){return this.#n({family:"events",options:e})}createLedgerStreamAdapter(e){throw new j("InvalidOptions",`${this.constructor.name} does not support ledger streams`)}#n(e){return Ba(e.options,()=>(ba(e),this.createLedgerStreamAdapter(e)))}async getAddressAliases(e){let t=S(e.address),n=ga(vd,wd,I.Address.serialize(t).toBytes()),{objects:[r]}=await this.getObjects({objectIds:[n],signal:e.signal,include:{content:!0}});if(r instanceof cn&&r.reason==="notFound")return{addressAliases:{address:t,enabled:!1,aliases:[t],objectId:n}};if(r instanceof Error)throw r;return{addressAliases:{address:t,enabled:!0,aliases:Ed.parse(r.content).aliases.contents,objectId:n}}}async getDynamicField(e){let t=Ne.parseFromStr((await this.core.mvr.resolveType({type:e.name.type,signal:e.signal})).type),n=Gt(e.parentId,t,e.name.bcs),{objects:[r]}=await this.getObjects({objectIds:[n],signal:e.signal,include:{previousTransaction:!0,content:!0}});if(r instanceof Error)throw r;let s=Fe(r.type),i=await r.content,o=s.typeParams[0],a=typeof o!="string"&&o.module==="dynamic_object_field"&&o.name==="Wrapper",c=i.slice(Xe+e.name.bcs.length),l=typeof s.typeParams[1]=="string"?s.typeParams[1]:H(s.typeParams[1]);return{dynamicField:{$kind:a?"DynamicObject":"DynamicField",fieldId:r.objectId,digest:r.digest,version:r.version,type:r.type,previousTransaction:r.previousTransaction,name:{type:typeof o=="string"?o:H(o),bcs:e.name.bcs},valueType:l,value:{type:l,bcs:c},childId:a?I.Address.parse(c):void 0}}}async getDynamicObjectField(e){let t=`0x2::dynamic_object_field::Wrapper<${(await this.core.mvr.resolveType({type:e.name.type,signal:e.signal})).type}>`,{dynamicField:n}=await this.getDynamicField({parentId:e.parentId,name:{type:t,bcs:e.name.bcs},signal:e.signal}),{object:r}=await this.getObject({objectId:n.childId,signal:e.signal,include:e.include});return{object:r}}async waitForTransaction(e){let{signal:t,timeout:n=60*1e3,pollSchedule:r,include:s}=e,i="result"in e&&e.result?(e.result.Transaction??e.result.FailedTransaction).digest:e.digest,o=t?AbortSignal.any([AbortSignal.timeout(n),t]):AbortSignal.timeout(n),a=new Promise((p,h)=>{o.addEventListener("abort",()=>h(o.reason))});a.catch(()=>{});let c=r??[0,300,600,1500,3500],l=Date.now(),f=0,d=c.length>0?c[c.length-1]-(c[c.length-2]??0):2e3;for(;;){if(f<c.length){let p=l+c[f]-Date.now();f++,p>0&&await Promise.race([new Promise(h=>setTimeout(h,p)),a])}else await Promise.race([new Promise(p=>setTimeout(p,d)),a]);o.throwIfAborted();try{return await this.getTransaction({digest:i,include:s,signal:o})}catch{}}}async signAndExecuteTransaction({transaction:e,signer:t,additionalSignatures:n=[],...r}){let s;e instanceof Uint8Array?s=e:(e.setSenderIfNotSet(t.toSuiAddress()),s=await e.build({client:this}));let{signature:i}=await t.signTransaction(s);return this.executeTransaction({transaction:s,signatures:[i,...n],...r})}};function ve(e){let t=typeof e;if(t=="object"){if(Array.isArray(e))return"array";if(e===null)return"null"}return t}function St(e){return e!==null&&typeof e=="object"&&!Array.isArray(e)}var Ze="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/".split(""),gr=[];for(let e=0;e<Ze.length;e++)gr[Ze[e].charCodeAt(0)]=e;gr[45]=Ze.indexOf("+");gr[95]=Ze.indexOf("/");function Pa(e){let t=e.length*3/4;e[e.length-2]=="="?t-=2:e[e.length-1]=="="&&(t-=1);let n=new Uint8Array(t),r=0,s=0,i,o=0;for(let a=0;a<e.length;a++){if(i=gr[e.charCodeAt(a)],i===void 0)switch(e[a]){case"=":s=0;case`
`:case"\r":case"	":case" ":continue;default:throw Error("invalid base64 string.")}switch(s){case 0:o=i,s=1;break;case 1:n[r++]=o<<2|(i&48)>>4,o=i,s=2;break;case 2:n[r++]=(o&15)<<4|(i&60)>>2,o=i,s=3;break;case 3:n[r++]=(o&3)<<6|i,s=0;break}}if(s==1)throw Error("invalid base64 string.");return n.subarray(0,r)}function Ua(e){let t="",n=0,r,s=0;for(let i=0;i<e.length;i++)switch(r=e[i],n){case 0:t+=Ze[r>>2],s=(r&3)<<4,n=1;break;case 1:t+=Ze[s|r>>4],s=(r&15)<<2,n=2;break;case 2:t+=Ze[s|r>>6],t+=Ze[r&63],n=0;break}return n&&(t+=Ze[s],t+="=",n==1&&(t+="=")),t}var Jt;(function(e){e.symbol=Symbol.for("protobuf-ts/unknown"),e.onRead=(n,r,s,i,o)=>{(t(r)?r[e.symbol]:r[e.symbol]=[]).push({no:s,wireType:i,data:o})},e.onWrite=(n,r,s)=>{for(let{no:i,wireType:o,data:a}of e.list(r))s.tag(i,o).raw(a)},e.list=(n,r)=>{if(t(n)){let s=n[e.symbol];return r?s.filter(i=>i.no==r):s}return[]},e.last=(n,r)=>e.list(n,r).slice(-1)[0];let t=n=>n&&Array.isArray(n[e.symbol])})(Jt||(Jt={}));var Q;(function(e){e[e.Varint=0]="Varint",e[e.Bit64=1]="Bit64",e[e.LengthDelimited=2]="LengthDelimited",e[e.StartGroup=3]="StartGroup",e[e.EndGroup=4]="EndGroup",e[e.Bit32=5]="Bit32"})(Q||(Q={}));function La(){let e=0,t=0;for(let r=0;r<28;r+=7){let s=this.buf[this.pos++];if(e|=(s&127)<<r,(s&128)==0)return this.assertBounds(),[e,t]}let n=this.buf[this.pos++];if(e|=(n&15)<<28,t=(n&112)>>4,(n&128)==0)return this.assertBounds(),[e,t];for(let r=3;r<=31;r+=7){let s=this.buf[this.pos++];if(t|=(s&127)<<r,(s&128)==0)return this.assertBounds(),[e,t]}throw new Error("invalid varint")}function Tr(e,t,n){for(let i=0;i<28;i=i+7){let o=e>>>i,a=!(!(o>>>7)&&t==0),c=(a?o|128:o)&255;if(n.push(c),!a)return}let r=e>>>28&15|(t&7)<<4,s=t>>3!=0;if(n.push((s?r|128:r)&255),!!s){for(let i=3;i<31;i=i+7){let o=t>>>i,a=!!(o>>>7),c=(a?o|128:o)&255;if(n.push(c),!a)return}n.push(t>>>31&1)}}var br=65536*65536;function di(e){let t=e[0]=="-";t&&(e=e.slice(1));let n=1e6,r=0,s=0;function i(o,a){let c=Number(e.slice(o,a));s*=n,r=r*n+c,r>=br&&(s=s+(r/br|0),r=r%br)}return i(-24,-18),i(-18,-12),i(-12,-6),i(-6),[t,r,s]}function vr(e,t){if(t>>>0<=2097151)return""+(br*t+(e>>>0));let n=e&16777215,r=(e>>>24|t<<8)>>>0&16777215,s=t>>16&65535,i=n+r*6777216+s*6710656,o=r+s*8147497,a=s*2,c=1e7;i>=c&&(o+=Math.floor(i/c),i%=c),o>=c&&(a+=Math.floor(o/c),o%=c);function l(f,d){let p=f?String(f):"";return d?"0000000".slice(p.length)+p:p}return l(a,0)+l(o,a)+l(i,1)}function pi(e,t){if(e>=0){for(;e>127;)t.push(e&127|128),e=e>>>7;t.push(e)}else{for(let n=0;n<9;n++)t.push(e&127|128),e=e>>7;t.push(1)}}function Va(){let e=this.buf[this.pos++],t=e&127;if((e&128)==0)return this.assertBounds(),t;if(e=this.buf[this.pos++],t|=(e&127)<<7,(e&128)==0)return this.assertBounds(),t;if(e=this.buf[this.pos++],t|=(e&127)<<14,(e&128)==0)return this.assertBounds(),t;if(e=this.buf[this.pos++],t|=(e&127)<<21,(e&128)==0)return this.assertBounds(),t;e=this.buf[this.pos++],t|=(e&15)<<28;for(let n=5;(e&128)!==0&&n<10;n++)e=this.buf[this.pos++];if((e&128)!=0)throw new Error("invalid varint");return this.assertBounds(),t>>>0}var J;function Sd(){let e=new DataView(new ArrayBuffer(8));J=globalThis.BigInt!==void 0&&typeof e.getBigInt64=="function"&&typeof e.getBigUint64=="function"&&typeof e.setBigInt64=="function"&&typeof e.setBigUint64=="function"?{MIN:BigInt("-9223372036854775808"),MAX:BigInt("9223372036854775807"),UMIN:BigInt("0"),UMAX:BigInt("18446744073709551615"),C:BigInt,V:e}:void 0}Sd();function $a(e){if(!e)throw new Error("BigInt unavailable, see https://github.com/timostamm/protobuf-ts/blob/v1.0.8/MANUAL.md#bigint-support")}var Fa=/^-?[0-9]+$/,Er=4294967296,wr=2147483648,kr=class{constructor(t,n){this.lo=t|0,this.hi=n|0}isZero(){return this.lo==0&&this.hi==0}toNumber(){let t=this.hi*Er+(this.lo>>>0);if(!Number.isSafeInteger(t))throw new Error("cannot convert to safe number");return t}},ne=class e extends kr{static from(t){if(J)switch(typeof t){case"string":if(t=="0")return this.ZERO;if(t=="")throw new Error("string is no integer");t=J.C(t);case"number":if(t===0)return this.ZERO;t=J.C(t);case"bigint":if(!t)return this.ZERO;if(t<J.UMIN)throw new Error("signed value for ulong");if(t>J.UMAX)throw new Error("ulong too large");return J.V.setBigUint64(0,t,!0),new e(J.V.getInt32(0,!0),J.V.getInt32(4,!0))}else switch(typeof t){case"string":if(t=="0")return this.ZERO;if(t=t.trim(),!Fa.test(t))throw new Error("string is no integer");let[n,r,s]=di(t);if(n)throw new Error("signed value for ulong");return new e(r,s);case"number":if(t==0)return this.ZERO;if(!Number.isSafeInteger(t))throw new Error("number is no integer");if(t<0)throw new Error("signed value for ulong");return new e(t,t/Er)}throw new Error("unknown value "+typeof t)}toString(){return J?this.toBigInt().toString():vr(this.lo,this.hi)}toBigInt(){return $a(J),J.V.setInt32(0,this.lo,!0),J.V.setInt32(4,this.hi,!0),J.V.getBigUint64(0,!0)}};ne.ZERO=new ne(0,0);var L=class e extends kr{static from(t){if(J)switch(typeof t){case"string":if(t=="0")return this.ZERO;if(t=="")throw new Error("string is no integer");t=J.C(t);case"number":if(t===0)return this.ZERO;t=J.C(t);case"bigint":if(!t)return this.ZERO;if(t<J.MIN)throw new Error("signed long too small");if(t>J.MAX)throw new Error("signed long too large");return J.V.setBigInt64(0,t,!0),new e(J.V.getInt32(0,!0),J.V.getInt32(4,!0))}else switch(typeof t){case"string":if(t=="0")return this.ZERO;if(t=t.trim(),!Fa.test(t))throw new Error("string is no integer");let[n,r,s]=di(t);if(n){if(s>wr||s==wr&&r!=0)throw new Error("signed long too small")}else if(s>=wr)throw new Error("signed long too large");let i=new e(r,s);return n?i.negate():i;case"number":if(t==0)return this.ZERO;if(!Number.isSafeInteger(t))throw new Error("number is no integer");return t>0?new e(t,t/Er):new e(-t,-t/Er).negate()}throw new Error("unknown value "+typeof t)}isNegative(){return(this.hi&wr)!==0}negate(){let t=~this.hi,n=this.lo;return n?n=~n+1:t+=1,new e(n,t)}toString(){if(J)return this.toBigInt().toString();if(this.isNegative()){let t=this.negate();return"-"+vr(t.lo,t.hi)}return vr(this.lo,this.hi)}toBigInt(){return $a(J),J.V.setInt32(0,this.lo,!0),J.V.setInt32(4,this.hi,!0),J.V.getBigInt64(0,!0)}};L.ZERO=new L(0,0);var Ga={readUnknownField:!0,readerFactory:e=>new mi(e)};function za(e){return e?Object.assign(Object.assign({},Ga),e):Ga}var mi=class{constructor(t,n){this.varint64=La,this.uint32=Va,this.buf=t,this.len=t.length,this.pos=0,this.view=new DataView(t.buffer,t.byteOffset,t.byteLength),this.textDecoder=n??new TextDecoder("utf-8",{fatal:!0,ignoreBOM:!0})}tag(){let t=this.uint32(),n=t>>>3,r=t&7;if(n<=0||r<0||r>5)throw new Error("illegal tag: field no "+n+" wire type "+r);return[n,r]}skip(t){let n=this.pos;switch(t){case Q.Varint:for(;this.buf[this.pos++]&128;);break;case Q.Bit64:this.pos+=4;case Q.Bit32:this.pos+=4;break;case Q.LengthDelimited:let r=this.uint32();this.pos+=r;break;case Q.StartGroup:let s;for(;(s=this.tag()[1])!==Q.EndGroup;)this.skip(s);break;default:throw new Error("cant skip wire type "+t)}return this.assertBounds(),this.buf.subarray(n,this.pos)}assertBounds(){if(this.pos>this.len)throw new RangeError("premature EOF")}int32(){return this.uint32()|0}sint32(){let t=this.uint32();return t>>>1^-(t&1)}int64(){return new L(...this.varint64())}uint64(){return new ne(...this.varint64())}sint64(){let[t,n]=this.varint64(),r=-(t&1);return t=(t>>>1|(n&1)<<31)^r,n=n>>>1^r,new L(t,n)}bool(){let[t,n]=this.varint64();return t!==0||n!==0}fixed32(){return this.view.getUint32((this.pos+=4)-4,!0)}sfixed32(){return this.view.getInt32((this.pos+=4)-4,!0)}fixed64(){return new ne(this.sfixed32(),this.sfixed32())}sfixed64(){return new L(this.sfixed32(),this.sfixed32())}float(){return this.view.getFloat32((this.pos+=4)-4,!0)}double(){return this.view.getFloat64((this.pos+=8)-8,!0)}bytes(){let t=this.uint32(),n=this.pos;return this.pos+=t,this.assertBounds(),this.buf.subarray(n,n+t)}string(){return this.textDecoder.decode(this.bytes())}};function M(e,t){if(!e)throw new Error(t)}var Id=34028234663852886e22,Od=-34028234663852886e22,Nd=4294967295,Ad=2147483647,Cd=-2147483648;function ht(e){if(typeof e!="number")throw new Error("invalid int 32: "+typeof e);if(!Number.isInteger(e)||e>Ad||e<Cd)throw new Error("invalid int 32: "+e)}function It(e){if(typeof e!="number")throw new Error("invalid uint 32: "+typeof e);if(!Number.isInteger(e)||e>Nd||e<0)throw new Error("invalid uint 32: "+e)}function qt(e){if(typeof e!="number")throw new Error("invalid float 32: "+typeof e);if(Number.isFinite(e)&&(e>Id||e<Od))throw new Error("invalid float 32: "+e)}var Wa={writeUnknownFields:!0,writerFactory:()=>new hi};function Ja(e){return e?Object.assign(Object.assign({},Wa),e):Wa}var hi=class{constructor(t){this.stack=[],this.textEncoder=t??new TextEncoder,this.chunks=[],this.buf=[]}finish(){this.chunks.push(new Uint8Array(this.buf));let t=0;for(let s=0;s<this.chunks.length;s++)t+=this.chunks[s].length;let n=new Uint8Array(t),r=0;for(let s=0;s<this.chunks.length;s++)n.set(this.chunks[s],r),r+=this.chunks[s].length;return this.chunks=[],n}fork(){return this.stack.push({chunks:this.chunks,buf:this.buf}),this.chunks=[],this.buf=[],this}join(){let t=this.finish(),n=this.stack.pop();if(!n)throw new Error("invalid state, fork stack empty");return this.chunks=n.chunks,this.buf=n.buf,this.uint32(t.byteLength),this.raw(t)}tag(t,n){return this.uint32((t<<3|n)>>>0)}raw(t){return this.buf.length&&(this.chunks.push(new Uint8Array(this.buf)),this.buf=[]),this.chunks.push(t),this}uint32(t){for(It(t);t>127;)this.buf.push(t&127|128),t=t>>>7;return this.buf.push(t),this}int32(t){return ht(t),pi(t,this.buf),this}bool(t){return this.buf.push(t?1:0),this}bytes(t){return this.uint32(t.byteLength),this.raw(t)}string(t){let n=this.textEncoder.encode(t);return this.uint32(n.byteLength),this.raw(n)}float(t){qt(t);let n=new Uint8Array(4);return new DataView(n.buffer).setFloat32(0,t,!0),this.raw(n)}double(t){let n=new Uint8Array(8);return new DataView(n.buffer).setFloat64(0,t,!0),this.raw(n)}fixed32(t){It(t);let n=new Uint8Array(4);return new DataView(n.buffer).setUint32(0,t,!0),this.raw(n)}sfixed32(t){ht(t);let n=new Uint8Array(4);return new DataView(n.buffer).setInt32(0,t,!0),this.raw(n)}sint32(t){return ht(t),t=(t<<1^t>>31)>>>0,pi(t,this.buf),this}sfixed64(t){let n=new Uint8Array(8),r=new DataView(n.buffer),s=L.from(t);return r.setInt32(0,s.lo,!0),r.setInt32(4,s.hi,!0),this.raw(n)}fixed64(t){let n=new Uint8Array(8),r=new DataView(n.buffer),s=ne.from(t);return r.setInt32(0,s.lo,!0),r.setInt32(4,s.hi,!0),this.raw(n)}int64(t){let n=L.from(t);return Tr(n.lo,n.hi,this.buf),this}sint64(t){let n=L.from(t),r=n.hi>>31,s=n.lo<<1^r,i=(n.hi<<1|n.lo>>>31)^r;return Tr(s,i,this.buf),this}uint64(t){let n=ne.from(t);return Tr(n.lo,n.hi,this.buf),this}};var qa={emitDefaultValues:!1,enumAsInteger:!1,useProtoFieldName:!1,prettySpaces:0},Ha={ignoreUnknownFields:!1};function Xa(e){return e?Object.assign(Object.assign({},Ha),e):Ha}function Ya(e){return e?Object.assign(Object.assign({},qa),e):qa}var Sr=Symbol.for("protobuf-ts/message-type");function yi(e){let t=!1,n=[];for(let r=0;r<e.length;r++){let s=e.charAt(r);s=="_"?t=!0:/\d/.test(s)?(n.push(s),t=!0):t?(n.push(s.toUpperCase()),t=!1):r==0?n.push(s.toLowerCase()):n.push(s)}return n.join("")}var m;(function(e){e[e.DOUBLE=1]="DOUBLE",e[e.FLOAT=2]="FLOAT",e[e.INT64=3]="INT64",e[e.UINT64=4]="UINT64",e[e.INT32=5]="INT32",e[e.FIXED64=6]="FIXED64",e[e.FIXED32=7]="FIXED32",e[e.BOOL=8]="BOOL",e[e.STRING=9]="STRING",e[e.BYTES=12]="BYTES",e[e.UINT32=13]="UINT32",e[e.SFIXED32=15]="SFIXED32",e[e.SFIXED64=16]="SFIXED64",e[e.SINT32=17]="SINT32",e[e.SINT64=18]="SINT64"})(m||(m={}));var me;(function(e){e[e.BIGINT=0]="BIGINT",e[e.STRING=1]="STRING",e[e.NUMBER=2]="NUMBER"})(me||(me={}));var vn;(function(e){e[e.NO=0]="NO",e[e.PACKED=1]="PACKED",e[e.UNPACKED=2]="UNPACKED"})(vn||(vn={}));function Qa(e){var t,n,r,s;return e.localName=(t=e.localName)!==null&&t!==void 0?t:yi(e.name),e.jsonName=(n=e.jsonName)!==null&&n!==void 0?n:yi(e.name),e.repeat=(r=e.repeat)!==null&&r!==void 0?r:vn.NO,e.opt=(s=e.opt)!==null&&s!==void 0?s:e.repeat||e.oneof?!1:e.kind=="message",e}function Za(e){if(typeof e!="object"||e===null||!e.hasOwnProperty("oneofKind"))return!1;switch(typeof e.oneofKind){case"string":return e[e.oneofKind]===void 0?!1:Object.keys(e).length==2;case"undefined":return Object.keys(e).length==1;default:return!1}}var Ir=class{constructor(t){var n;this.fields=(n=t.fields)!==null&&n!==void 0?n:[]}prepare(){if(this.data)return;let t=[],n=[],r=[];for(let s of this.fields)if(s.oneof)r.includes(s.oneof)||(r.push(s.oneof),t.push(s.oneof),n.push(s.oneof));else switch(n.push(s.localName),s.kind){case"scalar":case"enum":(!s.opt||s.repeat)&&t.push(s.localName);break;case"message":s.repeat&&t.push(s.localName);break;case"map":t.push(s.localName);break}this.data={req:t,known:n,oneofs:Object.values(r)}}is(t,n,r=!1){if(n<0)return!0;if(t==null||typeof t!="object")return!1;this.prepare();let s=Object.keys(t),i=this.data;if(s.length<i.req.length||i.req.some(o=>!s.includes(o))||!r&&s.some(o=>!i.known.includes(o)))return!1;if(n<1)return!0;for(let o of i.oneofs){let a=t[o];if(!Za(a))return!1;if(a.oneofKind===void 0)continue;let c=this.fields.find(l=>l.localName===a.oneofKind);if(!c||!this.field(a[a.oneofKind],c,r,n))return!1}for(let o of this.fields)if(o.oneof===void 0&&!this.field(t[o.localName],o,r,n))return!1;return!0}field(t,n,r,s){let i=n.repeat;switch(n.kind){case"scalar":return t===void 0?n.opt:i?this.scalars(t,n.T,s,n.L):this.scalar(t,n.T,n.L);case"enum":return t===void 0?n.opt:i?this.scalars(t,m.INT32,s):this.scalar(t,m.INT32);case"message":return t===void 0?!0:i?this.messages(t,n.T(),r,s):this.message(t,n.T(),r,s);case"map":if(typeof t!="object"||t===null)return!1;if(s<2)return!0;if(!this.mapKeys(t,n.K,s))return!1;switch(n.V.kind){case"scalar":return this.scalars(Object.values(t),n.V.T,s,n.V.L);case"enum":return this.scalars(Object.values(t),m.INT32,s);case"message":return this.messages(Object.values(t),n.V.T(),r,s)}break}return!0}message(t,n,r,s){return r?n.isAssignable(t,s):n.is(t,s)}messages(t,n,r,s){if(!Array.isArray(t))return!1;if(s<2)return!0;if(r){for(let i=0;i<t.length&&i<s;i++)if(!n.isAssignable(t[i],s-1))return!1}else for(let i=0;i<t.length&&i<s;i++)if(!n.is(t[i],s-1))return!1;return!0}scalar(t,n,r){let s=typeof t;switch(n){case m.UINT64:case m.FIXED64:case m.INT64:case m.SFIXED64:case m.SINT64:switch(r){case me.BIGINT:return s=="bigint";case me.NUMBER:return s=="number"&&!isNaN(t);default:return s=="string"}case m.BOOL:return s=="boolean";case m.STRING:return s=="string";case m.BYTES:return t instanceof Uint8Array;case m.DOUBLE:case m.FLOAT:return s=="number"&&!isNaN(t);default:return s=="number"&&Number.isInteger(t)}}scalars(t,n,r,s){if(!Array.isArray(t))return!1;if(r<2)return!0;if(Array.isArray(t)){for(let i=0;i<t.length&&i<r;i++)if(!this.scalar(t[i],n,s))return!1}return!0}mapKeys(t,n,r){let s=Object.keys(t);switch(n){case m.INT32:case m.FIXED32:case m.SFIXED32:case m.SINT32:case m.UINT32:return this.scalars(s.slice(0,r).map(i=>parseInt(i)),n,r);case m.BOOL:return this.scalars(s.slice(0,r).map(i=>i=="true"?!0:i=="false"?!1:i),n,r);default:return this.scalars(s,n,r,me.STRING)}}};function be(e,t){switch(t){case me.BIGINT:return e.toBigInt();case me.NUMBER:return e.toNumber();default:return e.toString()}}var Or=class{constructor(t){this.info=t}prepare(){var t;if(this.fMap===void 0){this.fMap={};let n=(t=this.info.fields)!==null&&t!==void 0?t:[];for(let r of n)this.fMap[r.name]=r,this.fMap[r.jsonName]=r,this.fMap[r.localName]=r}}assert(t,n,r){if(!t){let s=ve(r);throw(s=="number"||s=="boolean")&&(s=r.toString()),new Error(`Cannot parse JSON ${s} for ${this.info.typeName}#${n}`)}}read(t,n,r){this.prepare();let s=[];for(let[i,o]of Object.entries(t)){let a=this.fMap[i];if(!a){if(!r.ignoreUnknownFields)throw new Error(`Found unknown field while reading ${this.info.typeName} from JSON format. JSON key: ${i}`);continue}let c=a.localName,l;if(a.oneof){if(o===null&&(a.kind!=="enum"||a.T()[0]!=="google.protobuf.NullValue"))continue;if(s.includes(a.oneof))throw new Error(`Multiple members of the oneof group "${a.oneof}" of ${this.info.typeName} are present in JSON.`);s.push(a.oneof),l=n[a.oneof]={oneofKind:c}}else l=n;if(a.kind=="map"){if(o===null)continue;this.assert(St(o),a.name,o);let f=l[c];for(let[d,p]of Object.entries(o)){this.assert(p!==null,a.name+" map value",null);let h;switch(a.V.kind){case"message":h=a.V.T().internalJsonRead(p,r);break;case"enum":if(h=this.enum(a.V.T(),p,a.name,r.ignoreUnknownFields),h===!1)continue;break;case"scalar":h=this.scalar(p,a.V.T,a.V.L,a.name);break}this.assert(h!==void 0,a.name+" map value",p);let v=d;a.K==m.BOOL&&(v=v=="true"?!0:v=="false"?!1:v),v=this.scalar(v,a.K,me.STRING,a.name).toString(),f[v]=h}}else if(a.repeat){if(o===null)continue;this.assert(Array.isArray(o),a.name,o);let f=l[c];for(let d of o){this.assert(d!==null,a.name,null);let p;switch(a.kind){case"message":p=a.T().internalJsonRead(d,r);break;case"enum":if(p=this.enum(a.T(),d,a.name,r.ignoreUnknownFields),p===!1)continue;break;case"scalar":p=this.scalar(d,a.T,a.L,a.name);break}this.assert(p!==void 0,a.name,o),f.push(p)}}else switch(a.kind){case"message":if(o===null&&a.T().typeName!="google.protobuf.Value"){this.assert(a.oneof===void 0,a.name+" (oneof member)",null);continue}l[c]=a.T().internalJsonRead(o,r,l[c]);break;case"enum":if(o===null)continue;let f=this.enum(a.T(),o,a.name,r.ignoreUnknownFields);if(f===!1)continue;l[c]=f;break;case"scalar":if(o===null)continue;l[c]=this.scalar(o,a.T,a.L,a.name);break}}}enum(t,n,r,s){if(t[0]=="google.protobuf.NullValue"&&M(n===null||n==="NULL_VALUE",`Unable to parse field ${this.info.typeName}#${r}, enum ${t[0]} only accepts null.`),n===null)return 0;switch(typeof n){case"number":return M(Number.isInteger(n),`Unable to parse field ${this.info.typeName}#${r}, enum can only be integral number, got ${n}.`),n;case"string":let i=n;t[2]&&n.substring(0,t[2].length)===t[2]&&(i=n.substring(t[2].length));let o=t[1][i];return typeof o>"u"&&s?!1:(M(typeof o=="number",`Unable to parse field ${this.info.typeName}#${r}, enum ${t[0]} has no value for "${n}".`),o)}M(!1,`Unable to parse field ${this.info.typeName}#${r}, cannot parse enum value from ${typeof n}".`)}scalar(t,n,r,s){let i;try{switch(n){case m.DOUBLE:case m.FLOAT:if(t===null)return 0;if(t==="NaN")return Number.NaN;if(t==="Infinity")return Number.POSITIVE_INFINITY;if(t==="-Infinity")return Number.NEGATIVE_INFINITY;if(t===""){i="empty string";break}if(typeof t=="string"&&t.trim().length!==t.length){i="extra whitespace";break}if(typeof t!="string"&&typeof t!="number")break;let o=Number(t);if(Number.isNaN(o)){i="not a number";break}if(!Number.isFinite(o)){i="too large or small";break}return n==m.FLOAT&&qt(o),o;case m.INT32:case m.FIXED32:case m.SFIXED32:case m.SINT32:case m.UINT32:if(t===null)return 0;let a;if(typeof t=="number"?a=t:t===""?i="empty string":typeof t=="string"&&(t.trim().length!==t.length?i="extra whitespace":a=Number(t)),a===void 0)break;return n==m.UINT32?It(a):ht(a),a;case m.INT64:case m.SFIXED64:case m.SINT64:if(t===null)return be(L.ZERO,r);if(typeof t!="number"&&typeof t!="string")break;return be(L.from(t),r);case m.FIXED64:case m.UINT64:if(t===null)return be(ne.ZERO,r);if(typeof t!="number"&&typeof t!="string")break;return be(ne.from(t),r);case m.BOOL:if(t===null)return!1;if(typeof t!="boolean")break;return t;case m.STRING:if(t===null)return"";if(typeof t!="string"){i="extra whitespace";break}try{encodeURIComponent(t)}catch(c){c="invalid UTF8";break}return t;case m.BYTES:if(t===null||t==="")return new Uint8Array(0);if(typeof t!="string")break;return Pa(t)}}catch(o){i=o.message}this.assert(!1,s+(i?" - "+i:""),t)}};var Nr=class{constructor(t){var n;this.fields=(n=t.fields)!==null&&n!==void 0?n:[]}write(t,n){let r={},s=t;for(let i of this.fields){if(!i.oneof){let l=this.field(i,s[i.localName],n);l!==void 0&&(r[n.useProtoFieldName?i.name:i.jsonName]=l);continue}let o=s[i.oneof];if(o.oneofKind!==i.localName)continue;let a=i.kind=="scalar"||i.kind=="enum"?Object.assign(Object.assign({},n),{emitDefaultValues:!0}):n,c=this.field(i,o[i.localName],a);M(c!==void 0),r[n.useProtoFieldName?i.name:i.jsonName]=c}return r}field(t,n,r){let s;if(t.kind=="map"){M(typeof n=="object"&&n!==null);let i={};switch(t.V.kind){case"scalar":for(let[c,l]of Object.entries(n)){let f=this.scalar(t.V.T,l,t.name,!1,!0);M(f!==void 0),i[c.toString()]=f}break;case"message":let o=t.V.T();for(let[c,l]of Object.entries(n)){let f=this.message(o,l,t.name,r);M(f!==void 0),i[c.toString()]=f}break;case"enum":let a=t.V.T();for(let[c,l]of Object.entries(n)){M(l===void 0||typeof l=="number");let f=this.enum(a,l,t.name,!1,!0,r.enumAsInteger);M(f!==void 0),i[c.toString()]=f}break}(r.emitDefaultValues||Object.keys(i).length>0)&&(s=i)}else if(t.repeat){M(Array.isArray(n));let i=[];switch(t.kind){case"scalar":for(let c=0;c<n.length;c++){let l=this.scalar(t.T,n[c],t.name,t.opt,!0);M(l!==void 0),i.push(l)}break;case"enum":let o=t.T();for(let c=0;c<n.length;c++){M(n[c]===void 0||typeof n[c]=="number");let l=this.enum(o,n[c],t.name,t.opt,!0,r.enumAsInteger);M(l!==void 0),i.push(l)}break;case"message":let a=t.T();for(let c=0;c<n.length;c++){let l=this.message(a,n[c],t.name,r);M(l!==void 0),i.push(l)}break}(r.emitDefaultValues||i.length>0||r.emitDefaultValues)&&(s=i)}else switch(t.kind){case"scalar":s=this.scalar(t.T,n,t.name,t.opt,r.emitDefaultValues);break;case"enum":s=this.enum(t.T(),n,t.name,t.opt,r.emitDefaultValues,r.enumAsInteger);break;case"message":s=this.message(t.T(),n,t.name,r);break}return s}enum(t,n,r,s,i,o){if(t[0]=="google.protobuf.NullValue")return!i&&!s?void 0:null;if(n===void 0){M(s);return}if(!(n===0&&!i&&!s))return M(typeof n=="number"),M(Number.isInteger(n)),o||!t[1].hasOwnProperty(n)?n:t[2]?t[2]+t[1][n]:t[1][n]}message(t,n,r,s){return n===void 0?s.emitDefaultValues?null:void 0:t.internalJsonWrite(n,s)}scalar(t,n,r,s,i){if(n===void 0){M(s);return}let o=i||s;switch(t){case m.INT32:case m.SFIXED32:case m.SINT32:return n===0?o?0:void 0:(ht(n),n);case m.FIXED32:case m.UINT32:return n===0?o?0:void 0:(It(n),n);case m.FLOAT:qt(n);case m.DOUBLE:return n===0?o?0:void 0:(M(typeof n=="number"),Number.isNaN(n)?"NaN":n===Number.POSITIVE_INFINITY?"Infinity":n===Number.NEGATIVE_INFINITY?"-Infinity":n);case m.STRING:return n===""?o?"":void 0:(M(typeof n=="string"),n);case m.BOOL:return n===!1?o?!1:void 0:(M(typeof n=="boolean"),n);case m.UINT64:case m.FIXED64:M(typeof n=="number"||typeof n=="string"||typeof n=="bigint");let a=ne.from(n);return a.isZero()&&!o?void 0:a.toString();case m.INT64:case m.SFIXED64:case m.SINT64:M(typeof n=="number"||typeof n=="string"||typeof n=="bigint");let c=L.from(n);return c.isZero()&&!o?void 0:c.toString();case m.BYTES:return M(n instanceof Uint8Array),n.byteLength?Ua(n):o?"":void 0}}};function wn(e,t=me.STRING){switch(e){case m.BOOL:return!1;case m.UINT64:case m.FIXED64:return be(ne.ZERO,t);case m.INT64:case m.SFIXED64:case m.SINT64:return be(L.ZERO,t);case m.DOUBLE:case m.FLOAT:return 0;case m.BYTES:return new Uint8Array(0);case m.STRING:return"";default:return 0}}var Ar=class{constructor(t){this.info=t}prepare(){var t;if(!this.fieldNoToField){let n=(t=this.info.fields)!==null&&t!==void 0?t:[];this.fieldNoToField=new Map(n.map(r=>[r.no,r]))}}read(t,n,r,s){this.prepare();let i=s===void 0?t.len:t.pos+s;for(;t.pos<i;){let[o,a]=t.tag(),c=this.fieldNoToField.get(o);if(!c){let p=r.readUnknownField;if(p=="throw")throw new Error(`Unknown field ${o} (wire type ${a}) for ${this.info.typeName}`);let h=t.skip(a);p!==!1&&(p===!0?Jt.onRead:p)(this.info.typeName,n,o,a,h);continue}let l=n,f=c.repeat,d=c.localName;switch(c.oneof&&(l=l[c.oneof],l.oneofKind!==d&&(l=n[c.oneof]={oneofKind:d})),c.kind){case"scalar":case"enum":let p=c.kind=="enum"?m.INT32:c.T,h=c.kind=="scalar"?c.L:void 0;if(f){let w=l[d];if(a==Q.LengthDelimited&&p!=m.STRING&&p!=m.BYTES){let k=t.uint32()+t.pos;for(;t.pos<k;)w.push(this.scalar(t,p,h))}else w.push(this.scalar(t,p,h))}else l[d]=this.scalar(t,p,h);break;case"message":if(f){let w=l[d],k=c.T().internalBinaryRead(t,t.uint32(),r);w.push(k)}else l[d]=c.T().internalBinaryRead(t,t.uint32(),r,l[d]);break;case"map":let[v,E]=this.mapEntry(c,t,r);l[d][v]=E;break}}}mapEntry(t,n,r){let s=n.uint32(),i=n.pos+s,o,a;for(;n.pos<i;){let[c,l]=n.tag();switch(c){case 1:t.K==m.BOOL?o=n.bool().toString():o=this.scalar(n,t.K,me.STRING);break;case 2:switch(t.V.kind){case"scalar":a=this.scalar(n,t.V.T,t.V.L);break;case"enum":a=n.int32();break;case"message":a=t.V.T().internalBinaryRead(n,n.uint32(),r);break}break;default:throw new Error(`Unknown field ${c} (wire type ${l}) in map entry for ${this.info.typeName}#${t.name}`)}}if(o===void 0){let c=wn(t.K);o=t.K==m.BOOL?c.toString():c}if(a===void 0)switch(t.V.kind){case"scalar":a=wn(t.V.T,t.V.L);break;case"enum":a=0;break;case"message":a=t.V.T().create();break}return[o,a]}scalar(t,n,r){switch(n){case m.INT32:return t.int32();case m.STRING:return t.string();case m.BOOL:return t.bool();case m.DOUBLE:return t.double();case m.FLOAT:return t.float();case m.INT64:return be(t.int64(),r);case m.UINT64:return be(t.uint64(),r);case m.FIXED64:return be(t.fixed64(),r);case m.FIXED32:return t.fixed32();case m.BYTES:return t.bytes();case m.UINT32:return t.uint32();case m.SFIXED32:return t.sfixed32();case m.SFIXED64:return be(t.sfixed64(),r);case m.SINT32:return t.sint32();case m.SINT64:return be(t.sint64(),r)}}};var Cr=class{constructor(t){this.info=t}prepare(){if(!this.fields){let t=this.info.fields?this.info.fields.concat():[];this.fields=t.sort((n,r)=>n.no-r.no)}}write(t,n,r){this.prepare();for(let i of this.fields){let o,a,c=i.repeat,l=i.localName;if(i.oneof){let f=t[i.oneof];if(f.oneofKind!==l)continue;o=f[l],a=!0}else o=t[l],a=!1;switch(i.kind){case"scalar":case"enum":let f=i.kind=="enum"?m.INT32:i.T;if(c)if(M(Array.isArray(o)),c==vn.PACKED)this.packed(n,f,i.no,o);else for(let d of o)this.scalar(n,f,i.no,d,!0);else o===void 0?M(i.opt):this.scalar(n,f,i.no,o,a||i.opt);break;case"message":if(c){M(Array.isArray(o));for(let d of o)this.message(n,r,i.T(),i.no,d)}else this.message(n,r,i.T(),i.no,o);break;case"map":M(typeof o=="object"&&o!==null);for(let[d,p]of Object.entries(o))this.mapEntry(n,r,i,d,p);break}}let s=r.writeUnknownFields;s!==!1&&(s===!0?Jt.onWrite:s)(this.info.typeName,t,n)}mapEntry(t,n,r,s,i){t.tag(r.no,Q.LengthDelimited),t.fork();let o=s;switch(r.K){case m.INT32:case m.FIXED32:case m.UINT32:case m.SFIXED32:case m.SINT32:o=Number.parseInt(s);break;case m.BOOL:M(s=="true"||s=="false"),o=s=="true";break}switch(this.scalar(t,r.K,1,o,!0),r.V.kind){case"scalar":this.scalar(t,r.V.T,2,i,!0);break;case"enum":this.scalar(t,m.INT32,2,i,!0);break;case"message":this.message(t,n,r.V.T(),2,i);break}t.join()}message(t,n,r,s,i){i!==void 0&&(r.internalBinaryWrite(i,t.tag(s,Q.LengthDelimited).fork(),n),t.join())}scalar(t,n,r,s,i){let[o,a,c]=this.scalarInfo(n,s);(!c||i)&&(t.tag(r,o),t[a](s))}packed(t,n,r,s){if(!s.length)return;M(n!==m.BYTES&&n!==m.STRING),t.tag(r,Q.LengthDelimited),t.fork();let[,i]=this.scalarInfo(n);for(let o=0;o<s.length;o++)t[i](s[o]);t.join()}scalarInfo(t,n){let r=Q.Varint,s,i=n===void 0,o=n===0;switch(t){case m.INT32:s="int32";break;case m.STRING:o=i||!n.length,r=Q.LengthDelimited,s="string";break;case m.BOOL:o=n===!1,s="bool";break;case m.UINT32:s="uint32";break;case m.DOUBLE:r=Q.Bit64,s="double";break;case m.FLOAT:r=Q.Bit32,s="float";break;case m.INT64:o=i||L.from(n).isZero(),s="int64";break;case m.UINT64:o=i||ne.from(n).isZero(),s="uint64";break;case m.FIXED64:o=i||ne.from(n).isZero(),r=Q.Bit64,s="fixed64";break;case m.BYTES:o=i||!n.byteLength,r=Q.LengthDelimited,s="bytes";break;case m.FIXED32:r=Q.Bit32,s="fixed32";break;case m.SFIXED32:r=Q.Bit32,s="sfixed32";break;case m.SFIXED64:o=i||L.from(n).isZero(),r=Q.Bit64,s="sfixed64";break;case m.SINT32:s="sint32";break;case m.SINT64:o=i||L.from(n).isZero(),s="sint64";break}return[r,s,i||o]}};function Ka(e){let t=e.messagePrototype?Object.create(e.messagePrototype):Object.defineProperty({},Sr,{value:e});for(let n of e.fields){let r=n.localName;if(!n.opt)if(n.oneof)t[n.oneof]={oneofKind:void 0};else if(n.repeat)t[r]=[];else switch(n.kind){case"scalar":t[r]=wn(n.T,n.L);break;case"enum":t[r]=0;break;case"map":t[r]={};break}}return t}function _r(e,t,n){let r,s=n,i;for(let o of e.fields){let a=o.localName;if(o.oneof){let c=s[o.oneof];if(c?.oneofKind==null)continue;if(r=c[a],i=t[o.oneof],i.oneofKind=c.oneofKind,r==null){delete i[a];continue}}else if(r=s[a],i=t,r==null)continue;switch(o.repeat&&(i[a].length=r.length),o.kind){case"scalar":case"enum":if(o.repeat)for(let l=0;l<r.length;l++)i[a][l]=r[l];else i[a]=r;break;case"message":let c=o.T();if(o.repeat)for(let l=0;l<r.length;l++)i[a][l]=c.create(r[l]);else i[a]===void 0?i[a]=c.create(r):c.mergePartial(i[a],r);break;case"map":switch(o.V.kind){case"scalar":case"enum":Object.assign(i[a],r);break;case"message":let l=o.V.T();for(let f of Object.keys(r))i[a][f]=l.create(r[f]);break}break}}}function nc(e,t,n){if(t===n)return!0;if(!t||!n)return!1;for(let r of e.fields){let s=r.localName,i=r.oneof?t[r.oneof][s]:t[s],o=r.oneof?n[r.oneof][s]:n[s];switch(r.kind){case"enum":case"scalar":let a=r.kind=="enum"?m.INT32:r.T;if(!(r.repeat?ec(a,i,o):rc(a,i,o)))return!1;break;case"map":if(!(r.V.kind=="message"?tc(r.V.T(),Rr(i),Rr(o)):ec(r.V.kind=="enum"?m.INT32:r.V.T,Rr(i),Rr(o))))return!1;break;case"message":let c=r.T();if(!(r.repeat?tc(c,i,o):c.equals(i,o)))return!1;break}}return!0}var Rr=Object.values;function rc(e,t,n){if(t===n)return!0;if(e!==m.BYTES)return!1;let r=t,s=n;if(r.length!==s.length)return!1;for(let i=0;i<r.length;i++)if(r[i]!=s[i])return!1;return!0}function ec(e,t,n){if(t.length!==n.length)return!1;for(let r=0;r<t.length;r++)if(!rc(e,t[r],n[r]))return!1;return!0}function tc(e,t,n){if(t.length!==n.length)return!1;for(let r=0;r<t.length;r++)if(!e.equals(t[r],n[r]))return!1;return!0}var sc=Object.getOwnPropertyDescriptors(Object.getPrototypeOf({})),_d=sc[Sr]={},b=class{constructor(t,n,r){this.defaultCheckDepth=16,this.typeName=t,this.fields=n.map(Qa),this.options=r??{},_d.value=this,this.messagePrototype=Object.create(null,sc),this.refTypeCheck=new Ir(this),this.refJsonReader=new Or(this),this.refJsonWriter=new Nr(this),this.refBinReader=new Ar(this),this.refBinWriter=new Cr(this)}create(t){let n=Ka(this);return t!==void 0&&_r(this,n,t),n}clone(t){let n=this.create();return _r(this,n,t),n}equals(t,n){return nc(this,t,n)}is(t,n=this.defaultCheckDepth){return this.refTypeCheck.is(t,n,!1)}isAssignable(t,n=this.defaultCheckDepth){return this.refTypeCheck.is(t,n,!0)}mergePartial(t,n){_r(this,t,n)}fromBinary(t,n){let r=za(n);return this.internalBinaryRead(r.readerFactory(t),t.byteLength,r)}fromJson(t,n){return this.internalJsonRead(t,Xa(n))}fromJsonString(t,n){let r=JSON.parse(t);return this.fromJson(r,n)}toJson(t,n){return this.internalJsonWrite(t,Ya(n))}toJsonString(t,n){var r;let s=this.toJson(t,n);return JSON.stringify(s,null,(r=n?.prettySpaces)!==null&&r!==void 0?r:0)}toBinary(t,n){let r=Ja(n);return this.internalBinaryWrite(t,r.writerFactory(),r).finish()}internalJsonRead(t,n,r){if(t!==null&&typeof t=="object"&&!Array.isArray(t)){let s=r??this.create();return this.refJsonReader.read(t,s,n),s}throw new Error(`Unable to parse message ${this.typeName} from JSON ${ve(t)}.`)}internalJsonWrite(t,n){return this.refJsonWriter.write(t,n)}internalBinaryWrite(t,n,r){return this.refBinWriter.write(t,n,r),n}internalBinaryRead(t,n,r,s){let i=s??this.create();return this.refBinReader.read(t,i,r,n),i}};var Rd=class extends b{constructor(){super("google.protobuf.Duration",[{no:1,name:"seconds",kind:"scalar",T:3,L:0},{no:2,name:"nanos",kind:"scalar",T:5}])}internalJsonWrite(e,t){let n=L.from(e.seconds).toNumber();if(n>315576e6||n<-315576e6)throw new Error("Duration value out of range.");let r=e.seconds.toString();if(n===0&&e.nanos<0&&(r="-"+r),e.nanos!==0){let s=Math.abs(e.nanos).toString();s="0".repeat(9-s.length)+s,s.substring(3)==="000000"?s=s.substring(0,3):s.substring(6)==="000"&&(s=s.substring(0,6)),r+="."+s}return r+"s"}internalJsonRead(e,t,n){if(typeof e!="string")throw new Error("Unable to parse Duration from JSON "+ve(e)+". Expected string.");let r=e.match(/^(-?)([0-9]+)(?:\.([0-9]+))?s/);if(r===null)throw new Error("Unable to parse Duration from JSON string. Invalid format.");n||(n=this.create());let[,s,i,o]=r,a=L.from(s+i);if(a.toNumber()>315576e6||a.toNumber()<-315576e6)throw new Error("Unable to parse Duration from JSON string. Value out of range.");if(n.seconds=a.toBigInt(),typeof o=="string"){let c=s+o+"0".repeat(9-o.length);n.nanos=parseInt(c)}return n}},ic=new Rd;var Dd=class extends b{constructor(){super("sui.rpc.v2.JwkId",[{no:1,name:"iss",kind:"scalar",opt:!0,T:9},{no:2,name:"kid",kind:"scalar",opt:!0,T:9}])}},oc=new Dd,xd=class extends b{constructor(){super("sui.rpc.v2.Jwk",[{no:1,name:"kty",kind:"scalar",opt:!0,T:9},{no:2,name:"e",kind:"scalar",opt:!0,T:9},{no:3,name:"n",kind:"scalar",opt:!0,T:9},{no:4,name:"alg",kind:"scalar",opt:!0,T:9}])}},ac=new xd;var jd=class extends b{constructor(){super("sui.rpc.v2.Bcs",[{no:1,name:"name",kind:"scalar",opt:!0,T:9},{no:2,name:"value",kind:"scalar",opt:!0,T:12}])}},Ot=new jd;var we=(function(e){return e[e.OWNER_KIND_UNKNOWN=0]="OWNER_KIND_UNKNOWN",e[e.ADDRESS=1]="ADDRESS",e[e.OBJECT=2]="OBJECT",e[e.SHARED=3]="SHARED",e[e.IMMUTABLE=4]="IMMUTABLE",e[e.CONSENSUS_ADDRESS=5]="CONSENSUS_ADDRESS",e})({}),Bd=class extends b{constructor(){super("sui.rpc.v2.Owner",[{no:1,name:"kind",kind:"enum",opt:!0,T:()=>["sui.rpc.v2.Owner.OwnerKind",we]},{no:2,name:"address",kind:"scalar",opt:!0,T:9},{no:3,name:"version",kind:"scalar",opt:!0,T:4,L:0}])}},En=new Bd;var cc=(function(e){return e[e.NULL_VALUE=0]="NULL_VALUE",e})({}),Md=class extends b{constructor(){super("google.protobuf.Struct",[{no:1,name:"fields",kind:"map",K:9,V:{kind:"message",T:()=>Ae}}])}internalJsonWrite(e,t){let n={};for(let[r,s]of Object.entries(e.fields))n[r]=Ae.toJson(s);return n}internalJsonRead(e,t,n){if(!St(e))throw new globalThis.Error("Unable to parse message "+this.typeName+" from JSON "+ve(e)+".");n||(n=this.create());for(let[r,s]of globalThis.Object.entries(e))n.fields[r]=Ae.fromJson(s);return n}},uc=new Md,Pd=class extends b{constructor(){super("google.protobuf.Value",[{no:1,name:"null_value",kind:"enum",oneof:"kind",T:()=>["google.protobuf.NullValue",cc]},{no:2,name:"number_value",kind:"scalar",oneof:"kind",T:1},{no:3,name:"string_value",kind:"scalar",oneof:"kind",T:9},{no:4,name:"bool_value",kind:"scalar",oneof:"kind",T:8},{no:5,name:"struct_value",kind:"message",oneof:"kind",T:()=>uc},{no:6,name:"list_value",kind:"message",oneof:"kind",T:()=>lc}])}internalJsonWrite(e,t){if(e.kind.oneofKind===void 0)throw new globalThis.Error;switch(e.kind.oneofKind){case void 0:throw new globalThis.Error;case"boolValue":return e.kind.boolValue;case"nullValue":return null;case"numberValue":let n=e.kind.numberValue;if(typeof n=="number"&&!Number.isFinite(n))throw new globalThis.Error;return n;case"stringValue":return e.kind.stringValue;case"listValue":let r=this.fields.find(i=>i.no===6);if(r?.kind!=="message")throw new globalThis.Error;return r.T().toJson(e.kind.listValue);case"structValue":let s=this.fields.find(i=>i.no===5);if(s?.kind!=="message")throw new globalThis.Error;return s.T().toJson(e.kind.structValue)}}internalJsonRead(e,t,n){switch(n||(n=this.create()),typeof e){case"number":n.kind={oneofKind:"numberValue",numberValue:e};break;case"string":n.kind={oneofKind:"stringValue",stringValue:e};break;case"boolean":n.kind={oneofKind:"boolValue",boolValue:e};break;case"object":e===null?n.kind={oneofKind:"nullValue",nullValue:cc.NULL_VALUE}:globalThis.Array.isArray(e)?n.kind={oneofKind:"listValue",listValue:lc.fromJson(e)}:n.kind={oneofKind:"structValue",structValue:uc.fromJson(e)};break;default:throw new globalThis.Error("Unable to parse "+this.typeName+" from JSON "+ve(e))}return n}},Ae=new Pd,Ud=class extends b{constructor(){super("google.protobuf.ListValue",[{no:1,name:"values",kind:"message",repeat:2,T:()=>Ae}])}internalJsonWrite(e,t){return e.values.map(n=>Ae.toJson(n))}internalJsonRead(e,t,n){if(!globalThis.Array.isArray(e))throw new globalThis.Error("Unable to parse "+this.typeName+" from JSON "+ve(e));n||(n=this.create());let r=e.map(s=>Ae.fromJson(s));return n.values.push(...r),n}},lc=new Ud;var Ld=(function(e){return e[e.DATATYPE_KIND_UNKNOWN=0]="DATATYPE_KIND_UNKNOWN",e[e.STRUCT=1]="STRUCT",e[e.ENUM=2]="ENUM",e})({}),Vd=(function(e){return e[e.TYPE_UNKNOWN=0]="TYPE_UNKNOWN",e[e.ADDRESS=1]="ADDRESS",e[e.BOOL=2]="BOOL",e[e.U8=3]="U8",e[e.U16=4]="U16",e[e.U32=5]="U32",e[e.U64=6]="U64",e[e.U128=7]="U128",e[e.U256=8]="U256",e[e.VECTOR=9]="VECTOR",e[e.DATATYPE=10]="DATATYPE",e[e.TYPE_PARAMETER=11]="TYPE_PARAMETER",e})({}),$d=(function(e){return e[e.VISIBILITY_UNKNOWN=0]="VISIBILITY_UNKNOWN",e[e.PRIVATE=1]="PRIVATE",e[e.PUBLIC=2]="PUBLIC",e[e.FRIEND=3]="FRIEND",e})({}),Fd=(function(e){return e[e.REFERENCE_UNKNOWN=0]="REFERENCE_UNKNOWN",e[e.IMMUTABLE=1]="IMMUTABLE",e[e.MUTABLE=2]="MUTABLE",e})({}),dc=(function(e){return e[e.ABILITY_UNKNOWN=0]="ABILITY_UNKNOWN",e[e.COPY=1]="COPY",e[e.DROP=2]="DROP",e[e.STORE=3]="STORE",e[e.KEY=4]="KEY",e})({}),Gd=class extends b{constructor(){super("sui.rpc.v2.Package",[{no:1,name:"storage_id",kind:"scalar",opt:!0,T:9},{no:2,name:"original_id",kind:"scalar",opt:!0,T:9},{no:3,name:"version",kind:"scalar",opt:!0,T:4,L:0},{no:4,name:"modules",kind:"message",repeat:2,T:()=>Wd},{no:5,name:"type_origins",kind:"message",repeat:2,T:()=>rp},{no:6,name:"linkage",kind:"message",repeat:2,T:()=>ip}])}},pc=new Gd,zd=class extends b{constructor(){super("sui.rpc.v2.Module",[{no:1,name:"name",kind:"scalar",opt:!0,T:9},{no:2,name:"contents",kind:"scalar",opt:!0,T:12},{no:3,name:"datatypes",kind:"message",repeat:2,T:()=>qd},{no:4,name:"functions",kind:"message",repeat:2,T:()=>ep}])}},Wd=new zd,Jd=class extends b{constructor(){super("sui.rpc.v2.DatatypeDescriptor",[{no:1,name:"type_name",kind:"scalar",opt:!0,T:9},{no:2,name:"defining_id",kind:"scalar",opt:!0,T:9},{no:3,name:"module",kind:"scalar",opt:!0,T:9},{no:4,name:"name",kind:"scalar",opt:!0,T:9},{no:5,name:"abilities",kind:"enum",repeat:1,T:()=>["sui.rpc.v2.Ability",dc]},{no:6,name:"type_parameters",kind:"message",repeat:2,T:()=>mc},{no:7,name:"kind",kind:"enum",opt:!0,T:()=>["sui.rpc.v2.DatatypeDescriptor.DatatypeKind",Ld]},{no:8,name:"fields",kind:"message",repeat:2,T:()=>hc},{no:9,name:"variants",kind:"message",repeat:2,T:()=>Qd}])}},qd=new Jd,Hd=class extends b{constructor(){super("sui.rpc.v2.TypeParameter",[{no:1,name:"constraints",kind:"enum",repeat:1,T:()=>["sui.rpc.v2.Ability",dc]},{no:2,name:"is_phantom",kind:"scalar",opt:!0,T:8}])}},mc=new Hd,Xd=class extends b{constructor(){super("sui.rpc.v2.FieldDescriptor",[{no:1,name:"name",kind:"scalar",opt:!0,T:9},{no:2,name:"position",kind:"scalar",opt:!0,T:13},{no:3,name:"type",kind:"message",T:()=>gi}])}},hc=new Xd,Yd=class extends b{constructor(){super("sui.rpc.v2.VariantDescriptor",[{no:1,name:"name",kind:"scalar",opt:!0,T:9},{no:2,name:"position",kind:"scalar",opt:!0,T:13},{no:3,name:"fields",kind:"message",repeat:2,T:()=>hc}])}},Qd=new Yd,Zd=class extends b{constructor(){super("sui.rpc.v2.OpenSignatureBody",[{no:1,name:"type",kind:"enum",opt:!0,T:()=>["sui.rpc.v2.OpenSignatureBody.Type",Vd]},{no:2,name:"type_name",kind:"scalar",opt:!0,T:9},{no:3,name:"type_parameter_instantiation",kind:"message",repeat:2,T:()=>gi},{no:4,name:"type_parameter",kind:"scalar",opt:!0,T:13}])}},gi=new Zd,Kd=class extends b{constructor(){super("sui.rpc.v2.FunctionDescriptor",[{no:1,name:"name",kind:"scalar",opt:!0,T:9},{no:5,name:"visibility",kind:"enum",opt:!0,T:()=>["sui.rpc.v2.FunctionDescriptor.Visibility",$d]},{no:6,name:"is_entry",kind:"scalar",opt:!0,T:8},{no:7,name:"type_parameters",kind:"message",repeat:2,T:()=>mc},{no:8,name:"parameters",kind:"message",repeat:2,T:()=>fc},{no:9,name:"returns",kind:"message",repeat:2,T:()=>fc}])}},ep=new Kd,tp=class extends b{constructor(){super("sui.rpc.v2.OpenSignature",[{no:1,name:"reference",kind:"enum",opt:!0,T:()=>["sui.rpc.v2.OpenSignature.Reference",Fd]},{no:2,name:"body",kind:"message",T:()=>gi}])}},fc=new tp,np=class extends b{constructor(){super("sui.rpc.v2.TypeOrigin",[{no:1,name:"module_name",kind:"scalar",opt:!0,T:9},{no:2,name:"datatype_name",kind:"scalar",opt:!0,T:9},{no:3,name:"package_id",kind:"scalar",opt:!0,T:9}])}},rp=new np,sp=class extends b{constructor(){super("sui.rpc.v2.Linkage",[{no:1,name:"original_id",kind:"scalar",opt:!0,T:9},{no:2,name:"upgraded_id",kind:"scalar",opt:!0,T:9},{no:3,name:"upgraded_version",kind:"scalar",opt:!0,T:4,L:0}])}},ip=new sp;var op=class extends b{constructor(){super("sui.rpc.v2.Object",[{no:1,name:"bcs",kind:"message",T:()=>Ot},{no:2,name:"object_id",kind:"scalar",opt:!0,T:9},{no:3,name:"version",kind:"scalar",opt:!0,T:4,L:0},{no:4,name:"digest",kind:"scalar",opt:!0,T:9},{no:5,name:"owner",kind:"message",T:()=>En},{no:6,name:"object_type",kind:"scalar",opt:!0,T:9},{no:7,name:"has_public_transfer",kind:"scalar",opt:!0,T:8},{no:8,name:"contents",kind:"message",T:()=>Ot},{no:9,name:"package",kind:"message",T:()=>pc},{no:10,name:"previous_transaction",kind:"scalar",opt:!0,T:9},{no:11,name:"storage_rebate",kind:"scalar",opt:!0,T:4,L:0},{no:100,name:"json",kind:"message",T:()=>Ae},{no:101,name:"balance",kind:"scalar",opt:!0,T:4,L:0},{no:102,name:"display",kind:"message",T:()=>up}])}},bi=new op,ap=class extends b{constructor(){super("sui.rpc.v2.ObjectSet",[{no:1,name:"objects",kind:"message",repeat:2,T:()=>bi}])}},Qw=new ap,cp=class extends b{constructor(){super("sui.rpc.v2.Display",[{no:1,name:"output",kind:"message",T:()=>Ae},{no:2,name:"errors",kind:"message",T:()=>Ae}])}},up=new cp;var Ke=(function(e){return e[e.ARGUMENT_KIND_UNKNOWN=0]="ARGUMENT_KIND_UNKNOWN",e[e.GAS=1]="GAS",e[e.INPUT=2]="INPUT",e[e.RESULT=3]="RESULT",e})({}),lp=class extends b{constructor(){super("sui.rpc.v2.Argument",[{no:1,name:"kind",kind:"enum",opt:!0,T:()=>["sui.rpc.v2.Argument.ArgumentKind",Ke]},{no:2,name:"input",kind:"scalar",opt:!0,T:13},{no:3,name:"result",kind:"scalar",opt:!0,T:13},{no:4,name:"subresult",kind:"scalar",opt:!0,T:13}])}},ze=new lp;var Ce=(function(e){return e[e.INPUT_KIND_UNKNOWN=0]="INPUT_KIND_UNKNOWN",e[e.PURE=1]="PURE",e[e.IMMUTABLE_OR_OWNED=2]="IMMUTABLE_OR_OWNED",e[e.SHARED=3]="SHARED",e[e.RECEIVING=4]="RECEIVING",e[e.FUNDS_WITHDRAWAL=5]="FUNDS_WITHDRAWAL",e})({}),Ht=(function(e){return e[e.MUTABILITY_UNKNOWN=0]="MUTABILITY_UNKNOWN",e[e.IMMUTABLE=1]="IMMUTABLE",e[e.MUTABLE=2]="MUTABLE",e[e.NON_EXCLUSIVE_WRITE=3]="NON_EXCLUSIVE_WRITE",e})({}),yt=(function(e){return e[e.SOURCE_UNKNOWN=0]="SOURCE_UNKNOWN",e[e.SENDER=1]="SENDER",e[e.SPONSOR=2]="SPONSOR",e[e.SENDER_ALLOWANCE=3]="SENDER_ALLOWANCE",e})({}),fp=class extends b{constructor(){super("sui.rpc.v2.Input",[{no:1,name:"kind",kind:"enum",opt:!0,T:()=>["sui.rpc.v2.Input.InputKind",Ce]},{no:2,name:"pure",kind:"scalar",opt:!0,T:12},{no:3,name:"object_id",kind:"scalar",opt:!0,T:9},{no:4,name:"version",kind:"scalar",opt:!0,T:4,L:0},{no:5,name:"digest",kind:"scalar",opt:!0,T:9},{no:6,name:"mutable",kind:"scalar",opt:!0,T:8},{no:7,name:"mutability",kind:"enum",opt:!0,T:()=>["sui.rpc.v2.Input.Mutability",Ht]},{no:8,name:"funds_withdrawal",kind:"message",T:()=>pp},{no:1e3,name:"literal",kind:"message",T:()=>Ae}])}},yc=new fp,dp=class extends b{constructor(){super("sui.rpc.v2.FundsWithdrawal",[{no:1,name:"amount",kind:"scalar",opt:!0,T:4,L:0},{no:2,name:"coin_type",kind:"scalar",opt:!0,T:9},{no:3,name:"source",kind:"enum",opt:!0,T:()=>["sui.rpc.v2.FundsWithdrawal.Source",yt]},{no:4,name:"funder",kind:"scalar",opt:!0,T:9},{no:5,name:"allowance",kind:"scalar",opt:!0,T:9}])}},pp=new dp;var mp=class extends b{constructor(){super("google.protobuf.Timestamp",[{no:1,name:"seconds",kind:"scalar",T:3,L:0},{no:2,name:"nanos",kind:"scalar",T:5}])}now(){let e=this.create(),t=Date.now();return e.seconds=L.from(Math.floor(t/1e3)).toBigInt(),e.nanos=t%1e3*1e6,e}toDate(e){return new Date(L.from(e.seconds).toNumber()*1e3+Math.ceil(e.nanos/1e6))}fromDate(e){let t=this.create(),n=e.getTime();return t.seconds=L.from(Math.floor(n/1e3)).toBigInt(),t.nanos=(n%1e3+(n<0&&n%1e3!==0?1e3:0))*1e6,t}internalJsonWrite(e,t){let n=L.from(e.seconds).toNumber()*1e3;if(n<Date.parse("0001-01-01T00:00:00Z")||n>Date.parse("9999-12-31T23:59:59Z"))throw new Error("Unable to encode Timestamp to JSON. Must be from 0001-01-01T00:00:00Z to 9999-12-31T23:59:59Z inclusive.");if(e.nanos<0)throw new Error("Unable to encode invalid Timestamp to JSON. Nanos must not be negative.");let r="Z";if(e.nanos>0){let s=(e.nanos+1e9).toString().substring(1);s.substring(3)==="000000"?r="."+s.substring(0,3)+"Z":s.substring(6)==="000"?r="."+s.substring(0,6)+"Z":r="."+s+"Z"}return new Date(n).toISOString().replace(".000Z",r)}internalJsonRead(e,t,n){if(typeof e!="string")throw new Error("Unable to parse Timestamp from JSON "+ve(e)+".");let r=e.match(/^([0-9]{4})-([0-9]{2})-([0-9]{2})T([0-9]{2}):([0-9]{2}):([0-9]{2})(?:Z|\.([0-9]{3,9})Z|([+-][0-9][0-9]:[0-9][0-9]))$/);if(!r)throw new Error("Unable to parse Timestamp from JSON. Invalid format.");let s=Date.parse(r[1]+"-"+r[2]+"-"+r[3]+"T"+r[4]+":"+r[5]+":"+r[6]+(r[8]?r[8]:"Z"));if(Number.isNaN(s))throw new Error("Unable to parse Timestamp from JSON. Invalid value.");if(s<Date.parse("0001-01-01T00:00:00Z")||s>Date.parse("9999-12-31T23:59:59Z"))throw new globalThis.Error("Unable to parse Timestamp from JSON. Must be from 0001-01-01T00:00:00Z to 9999-12-31T23:59:59Z inclusive.");return n||(n=this.create()),n.seconds=L.from(s/1e3).toBigInt(),n.nanos=0,r[7]&&(n.nanos=parseInt("1"+r[7]+"0".repeat(9-r[7].length))-1e9),n}},kn=new mp;var hp=class extends b{constructor(){super("sui.rpc.v2.ObjectReference",[{no:1,name:"object_id",kind:"scalar",opt:!0,T:9},{no:2,name:"version",kind:"scalar",opt:!0,T:4,L:0},{no:3,name:"digest",kind:"scalar",opt:!0,T:9}])}},Dr=new hp;var We=(function(e){return e[e.TRANSACTION_EXPIRATION_KIND_UNKNOWN=0]="TRANSACTION_EXPIRATION_KIND_UNKNOWN",e[e.NONE=1]="NONE",e[e.EPOCH=2]="EPOCH",e[e.VALID_DURING=3]="VALID_DURING",e[e.VALIDITY=4]="VALIDITY",e})({}),ce=(function(e){return e[e.KIND_UNKNOWN=0]="KIND_UNKNOWN",e[e.PROGRAMMABLE_TRANSACTION=1]="PROGRAMMABLE_TRANSACTION",e[e.CHANGE_EPOCH=2]="CHANGE_EPOCH",e[e.GENESIS=3]="GENESIS",e[e.CONSENSUS_COMMIT_PROLOGUE_V1=4]="CONSENSUS_COMMIT_PROLOGUE_V1",e[e.AUTHENTICATOR_STATE_UPDATE=5]="AUTHENTICATOR_STATE_UPDATE",e[e.END_OF_EPOCH=6]="END_OF_EPOCH",e[e.RANDOMNESS_STATE_UPDATE=7]="RANDOMNESS_STATE_UPDATE",e[e.CONSENSUS_COMMIT_PROLOGUE_V2=8]="CONSENSUS_COMMIT_PROLOGUE_V2",e[e.CONSENSUS_COMMIT_PROLOGUE_V3=9]="CONSENSUS_COMMIT_PROLOGUE_V3",e[e.CONSENSUS_COMMIT_PROLOGUE_V4=10]="CONSENSUS_COMMIT_PROLOGUE_V4",e[e.PROGRAMMABLE_SYSTEM_TRANSACTION=11]="PROGRAMMABLE_SYSTEM_TRANSACTION",e})({}),fe=(function(e){return e[e.KIND_UNKNOWN=0]="KIND_UNKNOWN",e[e.CHANGE_EPOCH=1]="CHANGE_EPOCH",e[e.AUTHENTICATOR_STATE_CREATE=2]="AUTHENTICATOR_STATE_CREATE",e[e.AUTHENTICATOR_STATE_EXPIRE=3]="AUTHENTICATOR_STATE_EXPIRE",e[e.RANDOMNESS_STATE_CREATE=4]="RANDOMNESS_STATE_CREATE",e[e.DENY_LIST_STATE_CREATE=5]="DENY_LIST_STATE_CREATE",e[e.BRIDGE_STATE_CREATE=6]="BRIDGE_STATE_CREATE",e[e.BRIDGE_COMMITTEE_INIT=7]="BRIDGE_COMMITTEE_INIT",e[e.STORE_EXECUTION_TIME_OBSERVATIONS=8]="STORE_EXECUTION_TIME_OBSERVATIONS",e[e.ACCUMULATOR_ROOT_CREATE=9]="ACCUMULATOR_ROOT_CREATE",e[e.COIN_REGISTRY_CREATE=10]="COIN_REGISTRY_CREATE",e[e.DISPLAY_REGISTRY_CREATE=11]="DISPLAY_REGISTRY_CREATE",e[e.ADDRESS_ALIAS_STATE_CREATE=12]="ADDRESS_ALIAS_STATE_CREATE",e[e.WRITE_ACCUMULATOR_STORAGE_COST=13]="WRITE_ACCUMULATOR_STORAGE_COST",e[e.FORWARDING_ADDRESS_REGISTRY_CREATE=14]="FORWARDING_ADDRESS_REGISTRY_CREATE",e})({}),Ti=(function(e){return e[e.EXECUTION_TIME_OBSERVATION_KIND_UNKNOWN=0]="EXECUTION_TIME_OBSERVATION_KIND_UNKNOWN",e[e.MOVE_ENTRY_POINT=1]="MOVE_ENTRY_POINT",e[e.TRANSFER_OBJECTS=2]="TRANSFER_OBJECTS",e[e.SPLIT_COINS=3]="SPLIT_COINS",e[e.MERGE_COINS=4]="MERGE_COINS",e[e.PUBLISH=5]="PUBLISH",e[e.MAKE_MOVE_VECTOR=6]="MAKE_MOVE_VECTOR",e[e.UPGRADE=7]="UPGRADE",e})({}),yp=class extends b{constructor(){super("sui.rpc.v2.Transaction",[{no:1,name:"bcs",kind:"message",T:()=>Ot},{no:2,name:"digest",kind:"scalar",opt:!0,T:9},{no:3,name:"version",kind:"scalar",opt:!0,T:5},{no:4,name:"kind",kind:"message",T:()=>Sp},{no:5,name:"sender",kind:"scalar",opt:!0,T:9},{no:6,name:"gas_payment",kind:"message",T:()=>bp},{no:7,name:"expiration",kind:"message",T:()=>vp}])}},Xt=new yp,gp=class extends b{constructor(){super("sui.rpc.v2.GasPayment",[{no:1,name:"objects",kind:"message",repeat:2,T:()=>Dr},{no:2,name:"owner",kind:"scalar",opt:!0,T:9},{no:3,name:"price",kind:"scalar",opt:!0,T:4,L:0},{no:4,name:"budget",kind:"scalar",opt:!0,T:4,L:0}])}},bp=new gp,Tp=class extends b{constructor(){super("sui.rpc.v2.TransactionExpiration",[{no:1,name:"kind",kind:"enum",opt:!0,T:()=>["sui.rpc.v2.TransactionExpiration.TransactionExpirationKind",We]},{no:2,name:"epoch",kind:"scalar",opt:!0,T:4,L:0},{no:3,name:"min_epoch",kind:"scalar",opt:!0,T:4,L:0},{no:4,name:"min_timestamp",kind:"message",T:()=>kn},{no:5,name:"max_timestamp",kind:"message",T:()=>kn},{no:6,name:"chain",kind:"scalar",opt:!0,T:9},{no:7,name:"nonce",kind:"scalar",opt:!0,T:13},{no:8,name:"allowed_proposers",kind:"message",T:()=>Ep}])}},vp=new Tp,wp=class extends b{constructor(){super("sui.rpc.v2.AllowedProposers",[{no:1,name:"epoch",kind:"scalar",opt:!0,T:4,L:0},{no:2,name:"proposers",kind:"scalar",repeat:1,T:13}])}},Ep=new wp,kp=class extends b{constructor(){super("sui.rpc.v2.TransactionKind",[{no:1,name:"kind",kind:"enum",opt:!0,T:()=>["sui.rpc.v2.TransactionKind.Kind",ce]},{no:2,name:"programmable_transaction",kind:"message",oneof:"data",T:()=>Op},{no:3,name:"change_epoch",kind:"message",oneof:"data",T:()=>bc},{no:4,name:"genesis",kind:"message",oneof:"data",T:()=>Hp},{no:5,name:"consensus_commit_prologue",kind:"message",oneof:"data",T:()=>Yp},{no:6,name:"authenticator_state_update",kind:"message",oneof:"data",T:()=>sm},{no:7,name:"end_of_epoch",kind:"message",oneof:"data",T:()=>cm},{no:8,name:"randomness_state_update",kind:"message",oneof:"data",T:()=>Gp}])}},Sp=new kp,Ip=class extends b{constructor(){super("sui.rpc.v2.ProgrammableTransaction",[{no:1,name:"inputs",kind:"message",repeat:2,T:()=>yc},{no:2,name:"commands",kind:"message",repeat:2,T:()=>Ap}])}},Op=new Ip,Np=class extends b{constructor(){super("sui.rpc.v2.Command",[{no:1,name:"move_call",kind:"message",oneof:"command",T:()=>gc},{no:2,name:"transfer_objects",kind:"message",oneof:"command",T:()=>Rp},{no:3,name:"split_coins",kind:"message",oneof:"command",T:()=>xp},{no:4,name:"merge_coins",kind:"message",oneof:"command",T:()=>Bp},{no:5,name:"publish",kind:"message",oneof:"command",T:()=>Pp},{no:6,name:"make_move_vector",kind:"message",oneof:"command",T:()=>Lp},{no:7,name:"upgrade",kind:"message",oneof:"command",T:()=>$p}])}},Ap=new Np,Cp=class extends b{constructor(){super("sui.rpc.v2.MoveCall",[{no:1,name:"package",kind:"scalar",opt:!0,T:9},{no:2,name:"module",kind:"scalar",opt:!0,T:9},{no:3,name:"function",kind:"scalar",opt:!0,T:9},{no:4,name:"type_arguments",kind:"scalar",repeat:2,T:9},{no:5,name:"arguments",kind:"message",repeat:2,T:()=>ze}])}},gc=new Cp,_p=class extends b{constructor(){super("sui.rpc.v2.TransferObjects",[{no:1,name:"objects",kind:"message",repeat:2,T:()=>ze},{no:2,name:"address",kind:"message",T:()=>ze}])}},Rp=new _p,Dp=class extends b{constructor(){super("sui.rpc.v2.SplitCoins",[{no:1,name:"coin",kind:"message",T:()=>ze},{no:2,name:"amounts",kind:"message",repeat:2,T:()=>ze}])}},xp=new Dp,jp=class extends b{constructor(){super("sui.rpc.v2.MergeCoins",[{no:1,name:"coin",kind:"message",T:()=>ze},{no:2,name:"coins_to_merge",kind:"message",repeat:2,T:()=>ze}])}},Bp=new jp,Mp=class extends b{constructor(){super("sui.rpc.v2.Publish",[{no:1,name:"modules",kind:"scalar",repeat:2,T:12},{no:2,name:"dependencies",kind:"scalar",repeat:2,T:9}])}},Pp=new Mp,Up=class extends b{constructor(){super("sui.rpc.v2.MakeMoveVector",[{no:1,name:"element_type",kind:"scalar",opt:!0,T:9},{no:2,name:"elements",kind:"message",repeat:2,T:()=>ze}])}},Lp=new Up,Vp=class extends b{constructor(){super("sui.rpc.v2.Upgrade",[{no:1,name:"modules",kind:"scalar",repeat:2,T:12},{no:2,name:"dependencies",kind:"scalar",repeat:2,T:9},{no:3,name:"package",kind:"scalar",opt:!0,T:9},{no:4,name:"ticket",kind:"message",T:()=>ze}])}},$p=new Vp,Fp=class extends b{constructor(){super("sui.rpc.v2.RandomnessStateUpdate",[{no:1,name:"epoch",kind:"scalar",opt:!0,T:4,L:0},{no:2,name:"randomness_round",kind:"scalar",opt:!0,T:4,L:0},{no:3,name:"random_bytes",kind:"scalar",opt:!0,T:12},{no:4,name:"randomness_object_initial_shared_version",kind:"scalar",opt:!0,T:4,L:0}])}},Gp=new Fp,zp=class extends b{constructor(){super("sui.rpc.v2.ChangeEpoch",[{no:1,name:"epoch",kind:"scalar",opt:!0,T:4,L:0},{no:2,name:"protocol_version",kind:"scalar",opt:!0,T:4,L:0},{no:3,name:"storage_charge",kind:"scalar",opt:!0,T:4,L:0},{no:4,name:"computation_charge",kind:"scalar",opt:!0,T:4,L:0},{no:5,name:"storage_rebate",kind:"scalar",opt:!0,T:4,L:0},{no:6,name:"non_refundable_storage_fee",kind:"scalar",opt:!0,T:4,L:0},{no:7,name:"epoch_start_timestamp",kind:"message",T:()=>kn},{no:8,name:"system_packages",kind:"message",repeat:2,T:()=>Jp}])}},bc=new zp,Wp=class extends b{constructor(){super("sui.rpc.v2.SystemPackage",[{no:1,name:"version",kind:"scalar",opt:!0,T:4,L:0},{no:2,name:"modules",kind:"scalar",repeat:2,T:12},{no:3,name:"dependencies",kind:"scalar",repeat:2,T:9}])}},Jp=new Wp,qp=class extends b{constructor(){super("sui.rpc.v2.GenesisTransaction",[{no:1,name:"objects",kind:"message",repeat:2,T:()=>bi}])}},Hp=new qp,Xp=class extends b{constructor(){super("sui.rpc.v2.ConsensusCommitPrologue",[{no:1,name:"epoch",kind:"scalar",opt:!0,T:4,L:0},{no:2,name:"round",kind:"scalar",opt:!0,T:4,L:0},{no:3,name:"commit_timestamp",kind:"message",T:()=>kn},{no:4,name:"consensus_commit_digest",kind:"scalar",opt:!0,T:9},{no:5,name:"sub_dag_index",kind:"scalar",opt:!0,T:4,L:0},{no:6,name:"consensus_determined_version_assignments",kind:"message",T:()=>nm},{no:7,name:"additional_state_digest",kind:"scalar",opt:!0,T:9}])}},Yp=new Xp,Qp=class extends b{constructor(){super("sui.rpc.v2.VersionAssignment",[{no:1,name:"object_id",kind:"scalar",opt:!0,T:9},{no:2,name:"start_version",kind:"scalar",opt:!0,T:4,L:0},{no:3,name:"version",kind:"scalar",opt:!0,T:4,L:0}])}},Zp=new Qp,Kp=class extends b{constructor(){super("sui.rpc.v2.CanceledTransaction",[{no:1,name:"digest",kind:"scalar",opt:!0,T:9},{no:2,name:"version_assignments",kind:"message",repeat:2,T:()=>Zp}])}},em=new Kp,tm=class extends b{constructor(){super("sui.rpc.v2.ConsensusDeterminedVersionAssignments",[{no:1,name:"version",kind:"scalar",opt:!0,T:5},{no:3,name:"canceled_transactions",kind:"message",repeat:2,T:()=>em}])}},nm=new tm,rm=class extends b{constructor(){super("sui.rpc.v2.AuthenticatorStateUpdate",[{no:1,name:"epoch",kind:"scalar",opt:!0,T:4,L:0},{no:2,name:"round",kind:"scalar",opt:!0,T:4,L:0},{no:3,name:"new_active_jwks",kind:"message",repeat:2,T:()=>om},{no:4,name:"authenticator_object_initial_shared_version",kind:"scalar",opt:!0,T:4,L:0}])}},sm=new rm,im=class extends b{constructor(){super("sui.rpc.v2.ActiveJwk",[{no:1,name:"id",kind:"message",T:()=>oc},{no:2,name:"jwk",kind:"message",T:()=>ac},{no:3,name:"epoch",kind:"scalar",opt:!0,T:4,L:0}])}},om=new im,am=class extends b{constructor(){super("sui.rpc.v2.EndOfEpochTransaction",[{no:1,name:"transactions",kind:"message",repeat:2,T:()=>lm}])}},cm=new am,um=class extends b{constructor(){super("sui.rpc.v2.EndOfEpochTransactionKind",[{no:1,name:"kind",kind:"enum",opt:!0,T:()=>["sui.rpc.v2.EndOfEpochTransactionKind.Kind",fe]},{no:2,name:"change_epoch",kind:"message",oneof:"data",T:()=>bc},{no:3,name:"authenticator_state_expire",kind:"message",oneof:"data",T:()=>dm},{no:4,name:"execution_time_observations",kind:"message",oneof:"data",T:()=>mm},{no:5,name:"bridge_chain_id",kind:"scalar",oneof:"data",T:9},{no:6,name:"bridge_object_version",kind:"scalar",oneof:"data",T:4,L:0},{no:7,name:"storage_cost",kind:"scalar",oneof:"data",T:4,L:0}])}},lm=new um,fm=class extends b{constructor(){super("sui.rpc.v2.AuthenticatorStateExpire",[{no:1,name:"min_epoch",kind:"scalar",opt:!0,T:4,L:0},{no:2,name:"authenticator_object_initial_shared_version",kind:"scalar",opt:!0,T:4,L:0}])}},dm=new fm,pm=class extends b{constructor(){super("sui.rpc.v2.ExecutionTimeObservations",[{no:1,name:"version",kind:"scalar",opt:!0,T:5},{no:2,name:"observations",kind:"message",repeat:2,T:()=>ym}])}},mm=new pm,hm=class extends b{constructor(){super("sui.rpc.v2.ExecutionTimeObservation",[{no:1,name:"kind",kind:"enum",opt:!0,T:()=>["sui.rpc.v2.ExecutionTimeObservation.ExecutionTimeObservationKind",Ti]},{no:2,name:"move_entry_point",kind:"message",T:()=>gc},{no:3,name:"validator_observations",kind:"message",repeat:2,T:()=>bm}])}},ym=new hm,gm=class extends b{constructor(){super("sui.rpc.v2.ValidatorExecutionTimeObservation",[{no:1,name:"validator",kind:"scalar",opt:!0,T:12},{no:2,name:"duration",kind:"message",T:()=>ic}])}},bm=new gm;var xr,Tm={lang:void 0,message:void 0,abortEarly:void 0,abortPipeEarly:void 0};function vc(e){return!e&&!xr?Tm:{lang:e?.lang??xr?.lang,message:e?.message,abortEarly:e?.abortEarly??xr?.abortEarly,abortPipeEarly:e?.abortPipeEarly??xr?.abortPipeEarly}}var vm;function wm(e){return vm?.get(e)}var Em;function km(e){return Em?.get(e)}var Sm;function Im(e,t){return Sm?.get(e)?.get(t)}function vi(e){let t=typeof e;return t==="string"?`"${e}"`:t==="number"||t==="bigint"||t==="boolean"?`${e}`:t==="object"||t==="function"?(e&&Object.getPrototypeOf(e)?.constructor?.name)??"null":t}function ue(e,t,n,r,s){let i=s&&"input"in s?s.input:n.value,o=s?.expected??e.expects??null,a=s?.received??vi(i),c={kind:e.kind,type:e.type,input:i,expected:o,received:a,message:`Invalid ${t}: ${o?`Expected ${o} but r`:"R"}eceived ${a}`,requirement:e.requirement,path:s?.path,issues:s?.issues,lang:r.lang,abortEarly:r.abortEarly,abortPipeEarly:r.abortPipeEarly},l=e.kind==="schema",f=s?.message??e.message??Im(e.reference,c.lang)??(l?km(c.lang):null)??r.message??wm(c.lang);f!==void 0&&(c.message=typeof f=="function"?f(c):f),l&&(n.typed=!1),n.issues?n.issues.push(c):n.issues=[c]}function Om(e,t){return e===t||Number.isNaN(e)&&Number.isNaN(t)}function Nm(e,t){return Object.prototype.hasOwnProperty.call(e,t)&&t!=="__proto__"&&t!=="prototype"&&t!=="constructor"}function wi(e,t){let n=[...new Set(e)];return n.length>1?`(${n.join(` ${t} `)})`:n[0]??"never"}function ae(e){return e["~standard"]={version:1,vendor:"valibot",validate:t=>e["~run"]({value:t},vc())},e}var Am=class extends Error{constructor(e){super(e[0].message),this.name="ValiError",this.issues=e}};function Je(e,t){return{kind:"validation",type:"check",reference:Je,async:!1,expects:null,requirement:e,message:t,"~run"(n,r){return n.typed&&!this.requirement(n.value)&&ue(this,"input",n,r),n}}}function q(e){return{kind:"validation",type:"integer",reference:q,async:!1,expects:null,requirement:Number.isInteger,message:e,"~run"(t,n){return t.typed&&!this.requirement(t.value)&&ue(this,"integer",t,n),t}}}function Nt(e){return{kind:"transformation",type:"transform",reference:Nt,async:!1,operation:e,"~run"(t){return t.value=this.operation(t.value),t}}}var wc={abortEarly:!0};function Cm(e,t,n){return typeof e.fallback=="function"?e.fallback(t,n):e.fallback}function jr(e,t,n){return typeof e.default=="function"?e.default(t,n):e.default}function Sn(e,t){return!e["~run"]({value:t},wc).issues}function A(e,t){return ae({kind:"schema",type:"array",reference:A,expects:"Array",async:!1,item:e,message:t,"~run"(n,r){let s=n.value;if(Array.isArray(s)){n.typed=!0,n.value=[];for(let i=0;i<s.length;i++){let o=s[i],a=this.item["~run"]({value:o},r);if(a.issues){let c={type:"array",origin:"value",input:s,key:i,value:o};for(let l of a.issues)l.path?l.path.unshift(c):l.path=[c],n.issues?.push(l);if(n.issues||(n.issues=a.issues),r.abortEarly){n.typed=!1;break}}a.typed||(n.typed=!1),n.value.push(a.value)}}else ue(this,"type",n,r);return n}})}function Yt(e){return ae({kind:"schema",type:"bigint",reference:Yt,expects:"bigint",async:!1,message:e,"~run"(t,n){return typeof t.value=="bigint"?t.typed=!0:ue(this,"type",t,n),t}})}function et(e){return ae({kind:"schema",type:"boolean",reference:et,expects:"boolean",async:!1,message:e,"~run"(t,n){return typeof t.value=="boolean"?t.typed=!0:ue(this,"type",t,n),t}})}function At(e){return ae({kind:"schema",type:"lazy",reference:At,expects:"unknown",async:!1,getter:e,"~run"(t,n){return this.getter(t.value)["~run"](t,n)}})}function O(e,t){return ae({kind:"schema",type:"literal",reference:O,expects:vi(e),async:!1,literal:e,message:t,"~run"(n,r){return Om(n.value,this.literal)?n.typed=!0:ue(this,"type",n,r),n}})}function x(e,t){return ae({kind:"schema",type:"nullable",reference:x,expects:`(${e.expects} | null)`,async:!1,wrapped:e,default:t,"~run"(n,r){return n.value===null&&(this.default!==void 0&&(n.value=jr(this,n,r)),n.value===null)?(n.typed=!0,n):this.wrapped["~run"](n,r)}})}function tt(e,t){return ae({kind:"schema",type:"nullish",reference:tt,expects:`(${e.expects} | null | undefined)`,async:!1,wrapped:e,default:t,"~run"(n,r){return(n.value===null||n.value===void 0)&&(this.default!==void 0&&(n.value=jr(this,n,r)),n.value===null||n.value===void 0)?(n.typed=!0,n):this.wrapped["~run"](n,r)}})}function G(e){return ae({kind:"schema",type:"number",reference:G,expects:"number",async:!1,message:e,"~run"(t,n){return typeof t.value=="number"&&!isNaN(t.value)?t.typed=!0:ue(this,"type",t,n),t}})}function g(e,t){return ae({kind:"schema",type:"object",reference:g,expects:"Object",async:!1,entries:e,message:t,"~run"(n,r){let s=n.value;if(s&&typeof s=="object"){n.typed=!0,n.value={};for(let i in this.entries){let o=this.entries[i];if(i in s||(o.type==="exact_optional"||o.type==="optional"||o.type==="nullish")&&o.default!==void 0){let a=i in s?s[i]:jr(o),c=o["~run"]({value:a},r);if(c.issues){let l={type:"object",origin:"value",input:s,key:i,value:a};for(let f of c.issues)f.path?f.path.unshift(l):f.path=[l],n.issues?.push(f);if(n.issues||(n.issues=c.issues),r.abortEarly){n.typed=!1;break}}c.typed||(n.typed=!1),n.value[i]=c.value}else if(o.fallback!==void 0)n.value[i]=Cm(o);else if(o.type!=="exact_optional"&&o.type!=="optional"&&o.type!=="nullish"&&(ue(this,"key",n,r,{input:void 0,expected:`"${i}"`,path:[{type:"object",origin:"key",input:s,key:i,value:s[i]}]}),r.abortEarly))break}}else ue(this,"type",n,r);return n}})}function z(e,t){return ae({kind:"schema",type:"optional",reference:z,expects:`(${e.expects} | undefined)`,async:!1,wrapped:e,default:t,"~run"(n,r){return n.value===void 0&&(this.default!==void 0&&(n.value=jr(this,n,r)),n.value===void 0)?(n.typed=!0,n):this.wrapped["~run"](n,r)}})}function In(e,t){return ae({kind:"schema",type:"picklist",reference:In,expects:wi(e.map(vi),"|"),async:!1,options:e,message:t,"~run"(n,r){return this.options.includes(n.value)?n.typed=!0:ue(this,"type",n,r),n}})}function Ct(e,t,n){return ae({kind:"schema",type:"record",reference:Ct,expects:"Object",async:!1,key:e,value:t,message:n,"~run"(r,s){let i=r.value;if(i&&typeof i=="object"){r.typed=!0,r.value={};for(let o in i)if(Nm(i,o)){let a=i[o],c=this.key["~run"]({value:o},s);if(c.issues){let f={type:"object",origin:"key",input:i,key:o,value:a};for(let d of c.issues)d.path=[f],r.issues?.push(d);if(r.issues||(r.issues=c.issues),s.abortEarly){r.typed=!1;break}}let l=this.value["~run"]({value:a},s);if(l.issues){let f={type:"object",origin:"value",input:i,key:o,value:a};for(let d of l.issues)d.path?d.path.unshift(f):d.path=[f],r.issues?.push(d);if(r.issues||(r.issues=l.issues),s.abortEarly){r.typed=!1;break}}(!c.typed||!l.typed)&&(r.typed=!1),c.typed&&(r.value[c.value]=l.value)}}else ue(this,"type",r,s);return r}})}function N(e){return ae({kind:"schema",type:"string",reference:N,expects:"string",async:!1,message:e,"~run"(t,n){return typeof t.value=="string"?t.typed=!0:ue(this,"type",t,n),t}})}function On(e,t){return ae({kind:"schema",type:"tuple",reference:On,expects:"Array",async:!1,items:e,message:t,"~run"(n,r){let s=n.value;if(Array.isArray(s)){n.typed=!0,n.value=[];for(let i=0;i<this.items.length;i++){let o=s[i],a=this.items[i]["~run"]({value:o},r);if(a.issues){let c={type:"array",origin:"value",input:s,key:i,value:o};for(let l of a.issues)l.path?l.path.unshift(c):l.path=[c],n.issues?.push(l);if(n.issues||(n.issues=a.issues),r.abortEarly){n.typed=!1;break}}a.typed||(n.typed=!1),n.value.push(a.value)}}else ue(this,"type",n,r);return n}})}function Tc(e){let t;if(e)for(let n of e)if(t)for(let r of n.issues)t.push(r);else t=n.issues;return t}function ee(e,t){return ae({kind:"schema",type:"union",reference:ee,expects:wi(e.map(n=>n.expects),"|"),async:!1,options:e,message:t,"~run"(n,r){let s,i,o;for(let a of this.options){let c=a["~run"]({value:n.value},r);if(c.typed)if(c.issues)i?i.push(c):i=[c];else{s=c;break}else o?o.push(c):o=[c]}if(s)return s;if(i){if(i.length===1)return i[0];ue(this,"type",n,r,{issues:Tc(i)}),n.typed=!0}else{if(o?.length===1)return o[0];ue(this,"type",n,r,{issues:Tc(o)})}return n}})}function Pe(){return ae({kind:"schema",type:"unknown",reference:Pe,expects:"unknown",async:!1,"~run"(e){return e.typed=!0,e}})}function Ei(e,t,n){return ae({kind:"schema",type:"variant",reference:Ei,expects:"Object",async:!1,key:e,options:t,message:n,"~run"(r,s){let i=r.value;if(i&&typeof i=="object"){let o,a=0,c=this.key,l=[],f=(d,p)=>{for(let h of d.options){if(h.type==="variant")f(h,new Set(p).add(h.key));else{let v=!0,E=0;for(let w of p){let k=h.entries[w];if(w in i?k["~run"]({typed:!1,value:i[w]},wc).issues:k.type!=="exact_optional"&&k.type!=="optional"&&k.type!=="nullish"){v=!1,c!==w&&(a<E||a===E&&w in i&&!(c in i))&&(a=E,c=w,l=[]),c===w&&l.push(h.entries[w].expects);break}E++}if(v){let w=h["~run"]({value:i},s);(!o||!o.typed&&w.typed)&&(o=w)}}if(o&&!o.issues)break}};if(f(this,new Set([this.key])),o)return o;ue(this,"type",r,s,{input:i[c],expected:wi(l,"|"),path:[{type:"object",origin:"value",input:i,key:c,value:i[c]}]})}else ue(this,"type",r,s);return r}})}function P(e,t,n){let r=e["~run"]({value:t},vc(n));if(r.issues)throw new Am(r.issues);return r.value}function U(...e){return ae({...e[0],pipe:e,"~run"(t,n){for(let r of e)if(r.kind!=="metadata"){if(t.issues&&(r.kind==="schema"||r.kind==="transformation")){t.typed=!1;break}(!t.issues||!n.abortEarly&&!n.abortPipeEarly)&&(t=r["~run"](t,n))}return t}})}function Le(e){let t=Object.keys(e).map(n=>g({[n]:e[n],$kind:O(n)}));return U(Pe(),Je(n=>Ec(n,e)===void 0,({input:n,message:r})=>Ec(n,e)??r),Nt(_m),Ei("$kind",t))}function kc(e){return typeof e!="object"||e===null?null:"$kind"in e&&typeof e.$kind=="string"?e.$kind:Object.keys(e).find(t=>t!=="$kind")??null}function _m(e){if(typeof e!="object"||e===null||"$kind"in e)return e;let t=kc(e);return t===null?e:{...e,$kind:t}}function Ec(e,t){let n=kc(e);if(!(n===null||Object.hasOwn(t,n)))return`Unsupported enum variant "${n}". Expected one of: ${Object.keys(t).map(r=>`"${r}"`).join(", ")}.`}function Br(e,t){return U(g({...t.entries,$kind:z(O(e))}),Nt(n=>({...n,$kind:e})))}var bt=U(N(),Nt(e=>S(e)),Je(Oe)),de=bt,gt=N(),te=U(ee([N(),U(G(),q())]),Je(e=>{try{return BigInt(e),BigInt(e)>=0&&BigInt(e)<=18446744073709551615n}catch{return!1}},"Invalid u64")),Sc=U(G(),q(),Je(e=>e>=0&&e<2**32,"Invalid u32")),Ue=g({objectId:bt,version:te,digest:N()}),W=ee([Br("GasCoin",g({GasCoin:O(!0)})),Br("Input",g({Input:U(G(),q()),type:z(ee([O("pure"),O("object"),O("withdrawal")]))})),Br("Result",g({Result:U(G(),q())})),Br("NestedResult",g({NestedResult:On([U(G(),q()),U(G(),q())])}))]),Rm=g({budget:x(te),price:x(te),owner:x(bt),payment:x(A(Ue))}),ok=g({address:N(),module:N(),name:N(),typeParams:A(N())}),ki=ee([g({$kind:O("address")}),g({$kind:O("bool")}),g({$kind:O("u8")}),g({$kind:O("u16")}),g({$kind:O("u32")}),g({$kind:O("u64")}),g({$kind:O("u128")}),g({$kind:O("u256")}),g({$kind:O("unknown")}),g({$kind:O("vector"),vector:At(()=>ki)}),g({$kind:O("datatype"),datatype:g({typeName:N(),typeParameters:A(At(()=>ki))})}),g({$kind:O("typeParameter"),index:U(G(),q())})]),Dm=g({reference:x(ee([O("mutable"),O("immutable"),O("unknown")])),body:ki}),xm=g({package:de,module:N(),function:N(),typeArguments:A(N()),arguments:A(W),_argumentTypes:z(x(A(Dm)))}),jm=g({name:N(),inputs:Ct(N(),ee([W,A(W)])),data:Ct(N(),Pe())}),Bm=Le({MoveCall:xm,TransferObjects:g({objects:A(W),address:W}),SplitCoins:g({coin:W,amounts:A(W)}),MergeCoins:g({destination:W,sources:A(W)}),Publish:g({modules:A(gt),dependencies:A(de)}),MakeMoveVec:g({type:x(N()),elements:A(W)}),Upgrade:g({modules:A(gt),dependencies:A(de),package:de,ticket:W}),$Intent:jm}),Ic=Le({ImmOrOwnedObject:Ue,SharedObject:g({objectId:de,initialSharedVersion:te,mutable:et(),mutability:z(O("NonExclusiveWrite"))}),Receiving:Ue}),Mm=Le({MaxAmountU64:te}),Pm=Le({Balance:N()}),Um=Le({Sender:O(!0),Sponsor:O(!0),SenderAllowance:g({funder:bt,allowance:de})}),Si=g({reservation:Mm,typeArg:Pm,withdrawFrom:Um}),Lm=Le({Object:Ic,Pure:g({bytes:gt}),UnresolvedPure:g({value:Pe()}),UnresolvedObject:g({objectId:de,version:z(x(te)),digest:z(x(N())),initialSharedVersion:z(x(te)),mutable:z(x(et()))}),FundsWithdrawal:Si}),Ii=Le({Object:Ic,Pure:g({bytes:gt})}),Qt=g({minEpoch:x(te),maxEpoch:x(te),minTimestamp:x(te),maxTimestamp:x(te),chain:N(),nonce:Sc}),Vm=g({epoch:te,proposers:U(A(Sc),Je(e=>e.length>0,"Allowed proposers must not be empty"))}),Nn=g({...Qt.entries,allowedProposers:x(Vm)}),Oi=Le({None:O(!0),Epoch:te,ValidDuring:Qt,Validity:Nn}),Zt=g({version:O(2),sender:tt(bt),expiration:tt(Oi),gasData:Rm,inputs:A(Lm),commands:A(Bm)});var Ni=g({digest:N(),objectId:N(),version:ee([U(G(),q()),N(),Yt()])}),$m=Le({ImmOrOwned:Ni,Shared:g({objectId:de,initialSharedVersion:te,mutable:et()}),Receiving:Ni}),Oc=Le({Object:$m,Pure:A(U(G(),q()))}),Ac=ee([g({kind:O("Input"),index:U(G(),q()),value:Pe(),type:z(O("object"))}),g({kind:O("Input"),index:U(G(),q()),value:Pe(),type:O("pure")})]),Fm=ee([g({Epoch:U(G(),q())}),g({None:x(O(!0))}),g({ValidDuring:Qt}),g({Validity:Nn})]);function Gm(e){if(!e)return null;switch(e.$kind){case"Epoch":return{Epoch:Number(e.Epoch)};case"ValidDuring":return{ValidDuring:e.ValidDuring};case"Validity":return{Validity:e.Validity};case"None":return{None:!0};default:throw new Error(`Unknown transaction expiration: ${JSON.stringify(e)}`)}}function zm(e){if(!e)return null;if("Epoch"in e)return{Epoch:e.Epoch};if("ValidDuring"in e)return{ValidDuring:e.ValidDuring};if("Validity"in e)return{Validity:e.Validity};if("None"in e)return{None:!0};throw new Error(`Unknown transaction expiration in v1 transaction data: ${Object.keys(e).join(", ")}`)}var Nc=U(ee([G(),N(),Yt()]),Je(e=>{if(!["string","number","bigint"].includes(typeof e))return!1;try{return BigInt(e),!0}catch{return!1}})),Ai=ee([g({bool:x(O(!0))}),g({u8:x(O(!0))}),g({u64:x(O(!0))}),g({u128:x(O(!0))}),g({address:x(O(!0))}),g({signer:x(O(!0))}),g({vector:At(()=>Ai)}),g({struct:At(()=>Wm)}),g({u16:x(O(!0))}),g({u32:x(O(!0))}),g({u256:x(O(!0))})]),Wm=g({address:N(),module:N(),name:N(),typeParams:A(Ai)}),Jm=g({budget:z(Nc),price:z(Nc),payment:z(A(Ni)),owner:z(N())}),qm=[Ac,g({kind:O("GasCoin")}),g({kind:O("Result"),index:U(G(),q())}),g({kind:O("NestedResult"),index:U(G(),q()),resultIndex:U(G(),q())})],st=ee([...qm]),Hm=g({kind:O("MoveCall"),target:U(N(),Je(e=>e.split("::").length===3)),typeArguments:A(N()),arguments:A(st)}),Xm=g({kind:O("TransferObjects"),objects:A(st),address:st}),Ym=g({kind:O("SplitCoins"),coin:st,amounts:A(st)}),Qm=g({kind:O("MergeCoins"),destination:st,sources:A(st)}),Zm=g({kind:O("MakeMoveVec"),type:ee([g({Some:Ai}),g({None:x(O(!0))})]),objects:A(st)}),Km=ee([Hm,Xm,Ym,Qm,g({kind:O("Publish"),modules:A(A(U(G(),q()))),dependencies:A(N())}),g({kind:O("Upgrade"),modules:A(A(U(G(),q()))),dependencies:A(N()),packageId:N(),ticket:st}),Zm]),dk=g({version:O(1),sender:z(N()),expiration:tt(Fm),gasConfig:Jm,inputs:A(Ac),transactions:A(Km)});function Cc(e){let t=e.inputs.map((n,r)=>{if(n.Object)return{kind:"Input",index:r,value:{Object:n.Object.ImmOrOwnedObject?{ImmOrOwned:n.Object.ImmOrOwnedObject}:n.Object.Receiving?{Receiving:{digest:n.Object.Receiving.digest,version:n.Object.Receiving.version,objectId:n.Object.Receiving.objectId}}:{Shared:{mutable:n.Object.SharedObject.mutable,initialSharedVersion:n.Object.SharedObject.initialSharedVersion,objectId:n.Object.SharedObject.objectId}}},type:"object"};if(n.Pure)return{kind:"Input",index:r,value:{Pure:Array.from(B(n.Pure.bytes))},type:"pure"};if(n.UnresolvedPure)return{kind:"Input",type:"pure",index:r,value:n.UnresolvedPure.value};if(n.UnresolvedObject)return{kind:"Input",type:"object",index:r,value:n.UnresolvedObject.objectId};throw new Error("Invalid input")});return{version:1,sender:e.sender??void 0,expiration:Gm(e.expiration),gasConfig:{owner:e.gasData.owner??void 0,budget:e.gasData.budget??void 0,price:e.gasData.price??void 0,payment:e.gasData.payment??void 0},inputs:t,transactions:e.commands.map(n=>{if(n.MakeMoveVec)return{kind:"MakeMoveVec",type:n.MakeMoveVec.type===null?{None:!0}:{Some:Ne.parseFromStr(n.MakeMoveVec.type)},objects:n.MakeMoveVec.elements.map(r=>nt(r,t))};if(n.MergeCoins)return{kind:"MergeCoins",destination:nt(n.MergeCoins.destination,t),sources:n.MergeCoins.sources.map(r=>nt(r,t))};if(n.MoveCall)return{kind:"MoveCall",target:`${n.MoveCall.package}::${n.MoveCall.module}::${n.MoveCall.function}`,typeArguments:n.MoveCall.typeArguments,arguments:n.MoveCall.arguments.map(r=>nt(r,t))};if(n.Publish)return{kind:"Publish",modules:n.Publish.modules.map(r=>Array.from(B(r))),dependencies:n.Publish.dependencies};if(n.SplitCoins)return{kind:"SplitCoins",coin:nt(n.SplitCoins.coin,t),amounts:n.SplitCoins.amounts.map(r=>nt(r,t))};if(n.TransferObjects)return{kind:"TransferObjects",objects:n.TransferObjects.objects.map(r=>nt(r,t)),address:nt(n.TransferObjects.address,t)};if(n.Upgrade)return{kind:"Upgrade",modules:n.Upgrade.modules.map(r=>Array.from(B(r))),dependencies:n.Upgrade.dependencies,packageId:n.Upgrade.package,ticket:nt(n.Upgrade.ticket,t)};throw new Error(`Unknown transaction ${Object.keys(n)}`)})}}function nt(e,t){if(e.$kind==="GasCoin")return{kind:"GasCoin"};if(e.$kind==="Result")return{kind:"Result",index:e.Result};if(e.$kind==="NestedResult")return{kind:"NestedResult",index:e.NestedResult[0],resultIndex:e.NestedResult[1]};if(e.$kind==="Input")return t[e.Input];throw new Error(`Invalid argument ${Object.keys(e)}`)}function _c(e){return P(Zt,{version:2,sender:e.sender??null,expiration:zm(e.expiration),gasData:{owner:e.gasConfig.owner??null,budget:e.gasConfig.budget?.toString()??null,price:e.gasConfig.price?.toString()??null,payment:e.gasConfig.payment?.map(t=>({digest:t.digest,objectId:t.objectId,version:t.version.toString()}))??null},inputs:e.inputs.map(t=>{if(t.kind==="Input"){if(Sn(Oc,t.value)){let n=P(Oc,t.value);if(n.Object){if(n.Object.ImmOrOwned)return{Object:{ImmOrOwnedObject:{objectId:n.Object.ImmOrOwned.objectId,version:String(n.Object.ImmOrOwned.version),digest:n.Object.ImmOrOwned.digest}}};if(n.Object.Shared)return{Object:{SharedObject:{mutable:n.Object.Shared.mutable??null,initialSharedVersion:n.Object.Shared.initialSharedVersion,objectId:n.Object.Shared.objectId}}};if(n.Object.Receiving)return{Object:{Receiving:{digest:n.Object.Receiving.digest,version:String(n.Object.Receiving.version),objectId:n.Object.Receiving.objectId}}};throw new Error("Invalid object input")}return{Pure:{bytes:F(new Uint8Array(n.Pure))}}}return t.type==="object"?{UnresolvedObject:{objectId:t.value}}:{UnresolvedPure:{value:t.value}}}throw new Error("Invalid input")}),commands:e.transactions.map(t=>{switch(t.kind){case"MakeMoveVec":return{MakeMoveVec:{type:"Some"in t.type?Ne.tagToString(t.type.Some):null,elements:t.objects.map(n=>rt(n))}};case"MergeCoins":return{MergeCoins:{destination:rt(t.destination),sources:t.sources.map(n=>rt(n))}};case"MoveCall":{let[n,r,s]=t.target.split("::");return{MoveCall:{package:n,module:r,function:s,typeArguments:t.typeArguments,arguments:t.arguments.map(i=>rt(i))}}}case"Publish":return{Publish:{modules:t.modules.map(n=>F(Uint8Array.from(n))),dependencies:t.dependencies}};case"SplitCoins":return{SplitCoins:{coin:rt(t.coin),amounts:t.amounts.map(n=>rt(n))}};case"TransferObjects":return{TransferObjects:{objects:t.objects.map(n=>rt(n)),address:rt(t.address)}};case"Upgrade":return{Upgrade:{modules:t.modules.map(n=>F(Uint8Array.from(n))),dependencies:t.dependencies,package:t.packageId,ticket:rt(t.ticket)}}}throw new Error(`Unknown transaction ${Object.keys(t)}`)})})}function rt(e){switch(e.kind){case"GasCoin":return{GasCoin:!0};case"Result":return{Result:e.index};case"NestedResult":return{NestedResult:[e.index,e.resultIndex]};case"Input":return{Input:e.index}}}function Rc(e,t){let n=Array.from(`${e}::`).map(s=>s.charCodeAt(0)),r=new Uint8Array(n.length+t.length);return r.set(n),r.set(t,n.length),Ft(r,{dkLen:32})}function Kt(e){if(typeof e=="string")return S(e);if(e.Object)return e.Object.ImmOrOwnedObject?S(e.Object.ImmOrOwnedObject.objectId):e.Object.Receiving?S(e.Object.Receiving.objectId):S(e.Object.SharedObject.objectId);if(e.UnresolvedObject)return S(e.UnresolvedObject.objectId)}function Dc(e,t,n){let r=s=>{switch(s.$kind){case"Input":{let i=t.get(s.Input);if(i===void 0)throw new Error(`Input ${s.Input} not found in input mapping`);return{...s,Input:i}}case"Result":{let i=n.get(s.Result);return i!==void 0?{...s,Result:i}:s}case"NestedResult":{let i=n.get(s.NestedResult[0]);return i!==void 0?{...s,NestedResult:[i,s.NestedResult[1]]}:s}default:return s}};switch(e.$kind){case"MoveCall":e.MoveCall.arguments=e.MoveCall.arguments.map(r);break;case"TransferObjects":e.TransferObjects.objects=e.TransferObjects.objects.map(r),e.TransferObjects.address=r(e.TransferObjects.address);break;case"SplitCoins":e.SplitCoins.coin=r(e.SplitCoins.coin),e.SplitCoins.amounts=e.SplitCoins.amounts.map(r);break;case"MergeCoins":e.MergeCoins.destination=r(e.MergeCoins.destination),e.MergeCoins.sources=e.MergeCoins.sources.map(r);break;case"MakeMoveVec":e.MakeMoveVec.elements=e.MakeMoveVec.elements.map(r);break;case"Upgrade":e.Upgrade.ticket=r(e.Upgrade.ticket);break;case"$Intent":{let s=e.$Intent.inputs;e.$Intent.inputs={};for(let[i,o]of Object.entries(s))e.$Intent.inputs[i]=Array.isArray(o)?o.map(r):r(o);break}case"Publish":break}}function xc(e){return S(e).replace("0x","")}var qe=class _t{static fromKindBytes(t){let n=I.TransactionKind.parse(t).ProgrammableTransaction;if(!n)throw new Error("Unable to deserialize from bytes.");return _t.restore({version:2,sender:null,expiration:null,gasData:{budget:null,owner:null,payment:null,price:null},inputs:n.inputs,commands:n.commands})}static fromBytes(t){let n=I.TransactionData.parse(t)?.V1,r=n.kind.ProgrammableTransaction;if(!n||!r)throw new Error("Unable to deserialize from bytes.");return _t.restore({version:2,sender:n.sender,expiration:n.expiration,gasData:n.gasData,inputs:r.inputs,commands:r.commands})}static restore(t){return t.version===2?new _t(P(Zt,t)):new _t(P(Zt,_c(t)))}static getDigestFromBytes(t){return Ie(Rc("TransactionData",t))}constructor(t){this.version=2,this.sender=t?.sender??null,this.expiration=t?.expiration??null,this.inputs=t?.inputs??[],this.commands=t?.commands??[],this.gasData=t?.gasData??{budget:null,price:null,owner:null,payment:null}}build({maxSizeBytes:t=1/0,overrides:n,onlyTransactionKind:r}={}){let s=this.inputs,i=this.commands,o={ProgrammableTransaction:{inputs:s,commands:i}};if(r)return I.TransactionKind.serialize(o,{maxSize:t}).toBytes();let a=n?.expiration??this.expiration,c=n?.sender??this.sender,l={...this.gasData,...n?.gasData};if(!c)throw new Error("Missing transaction sender");if(!l.budget)throw new Error("Missing gas budget");if(!l.payment)throw new Error("Missing gas payment");if(!l.price)throw new Error("Missing gas price");let f={sender:xc(c),expiration:a||{None:!0},gasData:{payment:l.payment,owner:xc(this.gasData.owner??c),price:BigInt(l.price),budget:BigInt(l.budget)},kind:{ProgrammableTransaction:{inputs:s,commands:i}}};return I.TransactionData.serialize({V1:f},{maxSize:t}).toBytes()}addInput(t,n){let r=this.inputs.length;return this.inputs.push(n),{Input:r,type:t,$kind:"Input"}}getInputUses(t,n){this.mapArguments((r,s)=>(r.$kind==="Input"&&r.Input===t&&n(r,s),r))}mapCommandArguments(t,n){let r=this.commands[t];switch(r.$kind){case"MoveCall":r.MoveCall.arguments=r.MoveCall.arguments.map(i=>n(i,r,t));break;case"TransferObjects":r.TransferObjects.objects=r.TransferObjects.objects.map(i=>n(i,r,t)),r.TransferObjects.address=n(r.TransferObjects.address,r,t);break;case"SplitCoins":r.SplitCoins.coin=n(r.SplitCoins.coin,r,t),r.SplitCoins.amounts=r.SplitCoins.amounts.map(i=>n(i,r,t));break;case"MergeCoins":r.MergeCoins.destination=n(r.MergeCoins.destination,r,t),r.MergeCoins.sources=r.MergeCoins.sources.map(i=>n(i,r,t));break;case"MakeMoveVec":r.MakeMoveVec.elements=r.MakeMoveVec.elements.map(i=>n(i,r,t));break;case"Upgrade":r.Upgrade.ticket=n(r.Upgrade.ticket,r,t);break;case"$Intent":let s=r.$Intent.inputs;r.$Intent.inputs={};for(let[i,o]of Object.entries(s))r.$Intent.inputs[i]=Array.isArray(o)?o.map(a=>n(a,r,t)):n(o,r,t);break;case"Publish":break;default:throw new Error(`Unexpected transaction kind: ${r.$kind}`)}}mapArguments(t){for(let n of this.commands.keys())this.mapCommandArguments(n,t)}replaceCommand(t,n,r=t){if(!Array.isArray(n)){this.commands[t]=n;return}let s=n.length-1;this.commands.splice(t,1,...structuredClone(n)),this.mapArguments((i,o,a)=>{if(a<t+n.length)return i;if(typeof r!="number"&&(i.$kind==="Result"&&i.Result===t||i.$kind==="NestedResult"&&i.NestedResult[0]===t)){if(!("NestedResult"in i)||i.NestedResult[1]===0)return P(W,structuredClone(r));throw new Error(`Cannot replace command ${t} with a specific result type: NestedResult[${t}, ${i.NestedResult[1]}] references a nested element that cannot be mapped to the replacement result`)}switch(i.$kind){case"Result":i.Result===t&&typeof r=="number"&&(i.Result=r),i.Result>t&&(i.Result+=s);break;case"NestedResult":if(i.NestedResult[0]===t&&typeof r=="number")return{$kind:"NestedResult",NestedResult:[r,i.NestedResult[1]]};i.NestedResult[0]>t&&(i.NestedResult[0]+=s);break}return i})}replaceCommandWithTransaction(t,n,r){if(r.$kind!=="Result"&&r.$kind!=="NestedResult")throw new Error("Result must be of kind Result or NestedResult");this.insertTransaction(t,n),this.replaceCommand(t+n.commands.length,[],"Result"in r?{NestedResult:[r.Result+t,0]}:{NestedResult:[r.NestedResult[0]+t,r.NestedResult[1]]})}insertTransaction(t,n){let r=new Map,s=new Map;for(let a=0;a<n.inputs.length;a++){let c=n.inputs[a],l=Kt(c),f=-1;if(l!==void 0&&(f=this.inputs.findIndex(d=>Kt(d)===l),f!==-1&&this.inputs[f].Object?.SharedObject&&c.Object?.SharedObject&&(this.inputs[f].Object.SharedObject.mutable=this.inputs[f].Object.SharedObject.mutable||c.Object.SharedObject.mutable)),f!==-1)r.set(a,f);else{let d=this.inputs.length;this.inputs.push(c),r.set(a,d)}}for(let a=0;a<n.commands.length;a++)s.set(a,t+a);let i=[];for(let a=0;a<n.commands.length;a++){let c=structuredClone(n.commands[a]);Dc(c,r,s),i.push(c)}this.commands.splice(t,0,...i);let o=i.length;o>0&&this.mapArguments((a,c,l)=>{if(l>=t&&l<t+i.length)return a;switch(a.$kind){case"Result":a.Result>=t&&(a.Result+=o);break;case"NestedResult":a.NestedResult[0]>=t&&(a.NestedResult[0]+=o);break}return a})}getDigest(){let t=this.build({onlyTransactionKind:!1});return _t.getDigestFromBytes(t)}snapshot(){return P(Zt,this)}getData(){return this.snapshot()}shallowClone(){return new _t({version:this.version,sender:this.sender,expiration:this.expiration,gasData:{...this.gasData},inputs:[...this.inputs],commands:[...this.commands]})}applyResolvedData(t){this.sender||(this.sender=t.sender??null),this.expiration||(this.expiration=t.expiration??null),this.gasData.budget||(this.gasData.budget=t.gasData.budget),this.gasData.owner||(this.gasData.owner=t.gasData.owner??null),this.gasData.payment||(this.gasData.payment=t.gasData.payment),this.gasData.price||(this.gasData.price=t.gasData.price);for(let n=0;n<this.inputs.length;n++){let r=this.inputs[n],s=t.inputs[n];switch(r.$kind){case"UnresolvedPure":if(s.$kind!=="Pure")throw new Error(`Expected input at index ${n} to resolve to a Pure argument, but got ${JSON.stringify(s)}`);this.inputs[n]=s;break;case"UnresolvedObject":if(s.$kind!=="Object")throw new Error(`Expected input at index ${n} to resolve to an Object argument, but got ${JSON.stringify(s)}`);if(s.Object.$kind==="ImmOrOwnedObject"||s.Object.$kind==="Receiving"){let i=r.UnresolvedObject,o=s.Object.ImmOrOwnedObject??s.Object.Receiving;if(S(i.objectId)!==S(o.objectId)||i.version!=null&&i.version!==o.version||i.digest!=null&&i.digest!==o.digest||i.mutable!=null||i.initialSharedVersion!=null)throw new Error(`Input at index ${n} did not match unresolved object. ${JSON.stringify(i)} is not compatible with ${JSON.stringify(o)}`)}else if(s.Object.$kind==="SharedObject"){let i=r.UnresolvedObject,o=s.Object.SharedObject;if(S(i.objectId)!==S(o.objectId)||i.initialSharedVersion!=null&&i.initialSharedVersion!==o.initialSharedVersion||i.mutable!=null&&i.mutable!==o.mutable||i.version!=null||i.digest!=null)throw new Error(`Input at index ${n} did not match unresolved object. ${JSON.stringify(i)} is not compatible with ${JSON.stringify(o)}`)}else throw new Error(`Input at index ${n} resolved to an unexpected Object kind: ${JSON.stringify(s.Object)}`);this.inputs[n]=s;break}}}};function jc(e){let t=BigInt(e);return{seconds:t/1000n,nanos:Number(t%1000n)*1e6}}function Rt(e){return(e.seconds*1000n+BigInt(Math.floor(e.nanos/1e6))).toString()}function eh(e){switch(e.$kind){case"Pure":return{kind:Ce.PURE,pure:B(e.Pure.bytes)};case"Object":if(e.Object.$kind==="ImmOrOwnedObject")return{kind:Ce.IMMUTABLE_OR_OWNED,objectId:e.Object.ImmOrOwnedObject.objectId,version:BigInt(e.Object.ImmOrOwnedObject.version),digest:e.Object.ImmOrOwnedObject.digest};if(e.Object.$kind==="SharedObject")return{kind:Ce.SHARED,objectId:e.Object.SharedObject.objectId,version:BigInt(e.Object.SharedObject.initialSharedVersion),mutable:e.Object.SharedObject.mutable,...e.Object.SharedObject.mutability==="NonExclusiveWrite"?{mutability:Ht.NON_EXCLUSIVE_WRITE}:{}};if(e.Object.$kind==="Receiving")return{kind:Ce.RECEIVING,objectId:e.Object.Receiving.objectId,version:BigInt(e.Object.Receiving.version),digest:e.Object.Receiving.digest};throw new Error(`Unknown Object kind: ${JSON.stringify(e.Object)}`);case"UnresolvedObject":let t=e.UnresolvedObject;return{objectId:t.objectId,version:t.version?BigInt(t.version):t.initialSharedVersion?BigInt(t.initialSharedVersion):void 0,digest:t.digest??void 0,mutable:t.mutable??void 0};case"UnresolvedPure":throw new Error("Invalid input: untyped pure values are not supported");case"FundsWithdrawal":{let n=e.FundsWithdrawal;return{kind:Ce.FUNDS_WITHDRAWAL,fundsWithdrawal:{amount:n.reservation.$kind==="MaxAmountU64"?BigInt(n.reservation.MaxAmountU64):void 0,coinType:n.typeArg.$kind==="Balance"?n.typeArg.Balance:void 0,...th(n.withdrawFrom)}}}default:throw new Error(`Unknown CallArg kind: ${JSON.stringify(e)}`)}}function th(e){switch(e.$kind){case"Sender":return{source:yt.SENDER};case"Sponsor":return{source:yt.SPONSOR};case"SenderAllowance":return{source:yt.SENDER_ALLOWANCE,funder:e.SenderAllowance.funder,allowance:e.SenderAllowance.allowance};default:throw new Error(`Unknown WithdrawFrom kind: ${JSON.stringify(e)}`)}}function nh(e){switch(e?.source){case yt.SPONSOR:return{$kind:"Sponsor",Sponsor:!0};case yt.SENDER_ALLOWANCE:if(!e.funder||!e.allowance)throw new Error(`SENDER_ALLOWANCE withdrawal is missing funder or allowance: ${JSON.stringify(e)}`);return{$kind:"SenderAllowance",SenderAllowance:{funder:e.funder,allowance:e.allowance}};case yt.SENDER:return{$kind:"Sender",Sender:!0};default:throw new Error(`Unknown withdrawal source: ${e?.source}`)}}function it(e){if("GasCoin"in e)return{kind:Ke.GAS};if("Input"in e)return{kind:Ke.INPUT,input:e.Input};if("Result"in e)return{kind:Ke.RESULT,result:e.Result};if("NestedResult"in e)return{kind:Ke.RESULT,result:e.NestedResult[0],subresult:e.NestedResult[1]};throw new Error(`Unknown Argument: ${JSON.stringify(e)}`)}function rh(e){switch(e.$kind){case"MoveCall":return{command:{oneofKind:"moveCall",moveCall:{package:e.MoveCall.package,module:e.MoveCall.module,function:e.MoveCall.function,typeArguments:e.MoveCall.typeArguments,arguments:e.MoveCall.arguments.map(it)}}};case"TransferObjects":return{command:{oneofKind:"transferObjects",transferObjects:{objects:e.TransferObjects.objects.map(it),address:it(e.TransferObjects.address)}}};case"SplitCoins":return{command:{oneofKind:"splitCoins",splitCoins:{coin:it(e.SplitCoins.coin),amounts:e.SplitCoins.amounts.map(it)}}};case"MergeCoins":return{command:{oneofKind:"mergeCoins",mergeCoins:{coin:it(e.MergeCoins.destination),coinsToMerge:e.MergeCoins.sources.map(it)}}};case"Publish":return{command:{oneofKind:"publish",publish:{modules:e.Publish.modules.map(t=>B(t)),dependencies:e.Publish.dependencies}}};case"MakeMoveVec":return{command:{oneofKind:"makeMoveVector",makeMoveVector:{elementType:e.MakeMoveVec.type??void 0,elements:e.MakeMoveVec.elements.map(it)}}};case"Upgrade":return{command:{oneofKind:"upgrade",upgrade:{modules:e.Upgrade.modules.map(t=>B(t)),dependencies:e.Upgrade.dependencies,package:e.Upgrade.package,ticket:it(e.Upgrade.ticket)}}};default:throw new Error(`Unknown Command kind: ${JSON.stringify(e)}`)}}function Ci(e){let t={version:1,kind:{data:{oneofKind:"programmableTransaction",programmableTransaction:{inputs:e.inputs.map(eh),commands:e.commands.map(rh)}}}};e.sender&&(t.sender=e.sender);let n=e.gasData.owner??e.sender;if(t.gasPayment={objects:e.gasData.payment?e.gasData.payment.map(r=>({objectId:r.objectId,version:BigInt(r.version),digest:r.digest})):[],price:e.gasData.price?BigInt(e.gasData.price):void 0,budget:e.gasData.budget?BigInt(e.gasData.budget):void 0},n&&(t.gasPayment.owner=n),e.expiration){if("None"in e.expiration)t.expiration={kind:We.NONE};else if(e.expiration.$kind==="Epoch")t.expiration={kind:We.EPOCH,epoch:BigInt(e.expiration.Epoch)};else if(e.expiration.$kind==="ValidDuring"||e.expiration.$kind==="Validity"){let r=e.expiration.$kind==="ValidDuring"?e.expiration.ValidDuring:e.expiration.Validity,s=e.expiration.$kind==="Validity"?e.expiration.Validity.allowedProposers:null;t.expiration={kind:e.expiration.$kind==="ValidDuring"?We.VALID_DURING:We.VALIDITY,minEpoch:r.minEpoch!=null?BigInt(r.minEpoch):void 0,epoch:r.maxEpoch!=null?BigInt(r.maxEpoch):void 0,minTimestamp:r.minTimestamp!=null?jc(r.minTimestamp):void 0,maxTimestamp:r.maxTimestamp!=null?jc(r.maxTimestamp):void 0,chain:r.chain,nonce:r.nonce,allowedProposers:s?{epoch:BigInt(s.epoch),proposers:ys(s.proposers)}:void 0}}}return t}function sh(e){let t=e.getData();return t.sender||(t.sender="0x0000000000000000000000000000000000000000000000000000000000000000"),Ci(t)}function Bc(e){let t=sh(e);return Xt.toJson(t)}function ih(e){switch(e.mutability){case Ht.IMMUTABLE:return{mutable:!1};case Ht.MUTABLE:return{mutable:!0};case Ht.NON_EXCLUSIVE_WRITE:return{mutable:!1,mutability:"NonExclusiveWrite"};default:throw new Error(`Unknown shared object mutability: ${e.mutability}`)}}function Mc(e){switch(e.kind){case Ce.PURE:return{$kind:"Pure",Pure:{bytes:F(e.pure)}};case Ce.IMMUTABLE_OR_OWNED:return{$kind:"Object",Object:{$kind:"ImmOrOwnedObject",ImmOrOwnedObject:{objectId:e.objectId,version:e.version.toString(),digest:e.digest}}};case Ce.SHARED:return{$kind:"Object",Object:{$kind:"SharedObject",SharedObject:{objectId:e.objectId,initialSharedVersion:e.version.toString(),...ih(e)}}};case Ce.RECEIVING:return{$kind:"Object",Object:{$kind:"Receiving",Receiving:{objectId:e.objectId,version:e.version.toString(),digest:e.digest}}};case Ce.FUNDS_WITHDRAWAL:return{$kind:"FundsWithdrawal",FundsWithdrawal:{reservation:{$kind:"MaxAmountU64",MaxAmountU64:e.fundsWithdrawal?.amount?.toString()??"0"},typeArg:{$kind:"Balance",Balance:e.fundsWithdrawal?.coinType??"0x2::sui::SUI"},withdrawFrom:nh(e.fundsWithdrawal)}};default:throw new Error(`Unknown Input kind: ${JSON.stringify(e)}`)}}function ot(e){switch(e.kind){case Ke.GAS:return{$kind:"GasCoin",GasCoin:!0};case Ke.INPUT:return{$kind:"Input",Input:e.input};case Ke.RESULT:return e.subresult!=null?{$kind:"NestedResult",NestedResult:[e.result,e.subresult]}:{$kind:"Result",Result:e.result};default:throw new Error(`Unknown Argument kind: ${JSON.stringify(e)}`)}}function Pc(e){let t=e.command;if(!t)throw new Error("Command is missing");switch(t.oneofKind){case"moveCall":return{$kind:"MoveCall",MoveCall:{package:t.moveCall.package,module:t.moveCall.module,function:t.moveCall.function,typeArguments:t.moveCall.typeArguments??[],arguments:t.moveCall.arguments.map(ot)}};case"transferObjects":return{$kind:"TransferObjects",TransferObjects:{objects:t.transferObjects.objects.map(ot),address:ot(t.transferObjects.address)}};case"splitCoins":return{$kind:"SplitCoins",SplitCoins:{coin:ot(t.splitCoins.coin),amounts:t.splitCoins.amounts.map(ot)}};case"mergeCoins":return{$kind:"MergeCoins",MergeCoins:{destination:ot(t.mergeCoins.coin),sources:t.mergeCoins.coinsToMerge.map(ot)}};case"publish":return{$kind:"Publish",Publish:{modules:t.publish.modules.map(n=>F(n)),dependencies:t.publish.dependencies??[]}};case"makeMoveVector":return{$kind:"MakeMoveVec",MakeMoveVec:{type:t.makeMoveVector.elementType??null,elements:t.makeMoveVector.elements.map(ot)}};case"upgrade":return{$kind:"Upgrade",Upgrade:{modules:t.upgrade.modules.map(n=>F(n)),dependencies:t.upgrade.dependencies??[],package:t.upgrade.package,ticket:ot(t.upgrade.ticket)}};default:throw new Error(`Unknown Command kind: ${JSON.stringify(t)}`)}}function Uc(e,{strict:t}){return{version:2,sender:e.sender??null,expiration:oh(e.expiration,t),gasData:{budget:e.gasPayment?.budget?.toString()??null,owner:e.gasPayment?.owner??null,payment:e.gasPayment?.objects?.map(n=>({objectId:n.objectId,version:n.version.toString(),digest:n.digest}))??null,price:e.gasPayment?.price?.toString()??null}}}function oh(e,t){if(!e)return null;switch(e.kind){case We.NONE:return{$kind:"None",None:!0};case We.EPOCH:return{$kind:"Epoch",Epoch:e.epoch.toString()};case We.VALID_DURING:return{$kind:"ValidDuring",ValidDuring:{minEpoch:e.minEpoch?.toString()??null,maxEpoch:e.epoch?.toString()??null,minTimestamp:e.minTimestamp?Rt(e.minTimestamp):null,maxTimestamp:e.maxTimestamp?Rt(e.maxTimestamp):null,chain:e.chain??"",nonce:e.nonce??0}};case We.VALIDITY:return{$kind:"Validity",Validity:{minEpoch:e.minEpoch?.toString()??null,maxEpoch:e.epoch?.toString()??null,minTimestamp:e.minTimestamp?Rt(e.minTimestamp):null,maxTimestamp:e.maxTimestamp?Rt(e.maxTimestamp):null,chain:e.chain??"",nonce:e.nonce??0,allowedProposers:e.allowedProposers?{epoch:e.allowedProposers.epoch?.toString()??"0",proposers:Yn(e.allowedProposers.proposers)}:null}};default:if(!t)return null;throw new Error(`Unknown transaction expiration kind: ${e.kind}`)}}function Lc(e){if(!e)return null;if(e.kind===we.IMMUTABLE)return{$kind:"Immutable",Immutable:!0};if(e.kind===we.ADDRESS)return{AddressOwner:e.address,$kind:"AddressOwner"};if(e.kind===we.OBJECT)return{$kind:"ObjectOwner",ObjectOwner:e.address};if(e.kind===we.SHARED)return{$kind:"Shared",Shared:{initialSharedVersion:e.version?.toString()}};if(e.kind===we.CONSENSUS_ADDRESS)return{$kind:"ConsensusAddressOwner",ConsensusAddressOwner:{startVersion:e.version?.toString(),owner:e.address}};throw new Error(`Unknown owner kind ${JSON.stringify(e,(t,n)=>typeof n=="bigint"?n.toString():n)}`)}var Vc={$kind:"Unknown",Unknown:!0};function $c(e){let t=Uc(e,{strict:!1}),n=ch(t);try{return ah(e.kind,t,n)}catch{return _i(n,Vc)}}function ah(e,t,n){let r=e?.kind;if(r===ce.PROGRAMMABLE_TRANSACTION||r===ce.PROGRAMMABLE_SYSTEM_TRANSACTION){let{inputs:s,commands:i}=Ee(e?.data,"programmableTransaction"),{kind:o,...a}=Fc(t,{inputs:s.map(Mc),commands:i.map(Pc)});return _i(a,r===ce.PROGRAMMABLE_TRANSACTION?{$kind:"ProgrammableTransaction",ProgrammableTransaction:o}:{$kind:"ProgrammableSystemTransaction",ProgrammableSystemTransaction:o})}return _i(n,fh(e))}function _i(e,t){let n=t.ProgrammableTransaction??t.ProgrammableSystemTransaction;return{...e,inputs:n?.inputs??[],commands:n?.commands??[],kind:t}}function ch(e){let{kind:t,...n}=Fc(e,{inputs:[],commands:[]});return n}function Fc(e,t){let{version:n,sender:r,gasData:s,expiration:i,inputs:o,commands:a}=qe.restore({...e,...t}).snapshot();return{version:n,sender:$(r,"sender"),gasData:{budget:String($(s.budget,"gas budget")),price:String($(s.price,"gas price")),owner:$(s.owner,"gas owner"),payment:$(s.payment,"gas payment").map(c=>({...c,version:String(c.version)}))},expiration:i??null,kind:{inputs:o.map(uh),commands:a.map(lh)}}}function uh(e){if(e.$kind==="UnresolvedPure"||e.$kind==="UnresolvedObject")throw new Error(`Unexpected ${e.$kind} input in ledger transaction data`);return e}function lh(e){if(e.$kind==="$Intent")throw new Error("Unexpected $Intent command in ledger transaction data");return e}function fh(e){let t=e?.data;switch(e?.kind){case ce.CHANGE_EPOCH:return{$kind:"ChangeEpoch",ChangeEpoch:Gc(Ee(t,"changeEpoch"))};case ce.GENESIS:return{$kind:"Genesis",Genesis:{objects:Ee(t,"genesis").objects.map(dh)}};case ce.CONSENSUS_COMMIT_PROLOGUE_V1:case ce.CONSENSUS_COMMIT_PROLOGUE_V2:case ce.CONSENSUS_COMMIT_PROLOGUE_V3:case ce.CONSENSUS_COMMIT_PROLOGUE_V4:return yh(e.kind,Ee(t,"consensusCommitPrologue"));case ce.AUTHENTICATOR_STATE_UPDATE:{let n=Ee(t,"authenticatorStateUpdate");return{$kind:"AuthenticatorStateUpdate",AuthenticatorStateUpdate:{epoch:K(n.epoch,"epoch"),round:K(n.round,"round"),newActiveJwks:n.newActiveJwks.map(r=>({jwkId:{iss:$(r.id?.iss,"jwk id iss"),kid:$(r.id?.kid,"jwk id kid")},jwk:{kty:$(r.jwk?.kty,"jwk kty"),e:$(r.jwk?.e,"jwk e"),n:$(r.jwk?.n,"jwk n"),alg:$(r.jwk?.alg,"jwk alg")},epoch:K(r.epoch,"jwk epoch")})),authenticatorObjectInitialSharedVersion:K(n.authenticatorObjectInitialSharedVersion,"authenticator object initial shared version")}}}case ce.END_OF_EPOCH:return{$kind:"EndOfEpochTransaction",EndOfEpochTransaction:Ee(t,"endOfEpoch").transactions.map(mh)};case ce.RANDOMNESS_STATE_UPDATE:{let n=Ee(t,"randomnessStateUpdate");return{$kind:"RandomnessStateUpdate",RandomnessStateUpdate:{epoch:K(n.epoch,"epoch"),randomnessRound:K(n.randomnessRound,"randomness round"),randomBytes:$(n.randomBytes,"random bytes"),randomnessObjectInitialSharedVersion:K(n.randomnessObjectInitialSharedVersion,"randomness object initial shared version")}}}default:throw new Error(`Unknown transaction kind: ${e?.kind}`)}}function dh(e){let t=$(e.objectType,"object type");return{objectId:S($(e.objectId,"object id")),version:K(e.version,"object version"),owner:ph(e.owner),type:t==="package"?t:H(t)}}function ph(e){let{kind:t,address:n,version:r}=$(e,"object owner");return(t===we.ADDRESS||t===we.OBJECT||t===we.CONSENSUS_ADDRESS)&&$(n,"object owner address"),(t===we.SHARED||t===we.CONSENSUS_ADDRESS)&&K(r,"object owner version"),Lc(e)}function mh(e){try{return hh(e)}catch{return Vc}}function hh(e){let t=e.data;switch(e.kind){case fe.CHANGE_EPOCH:return{$kind:"ChangeEpoch",ChangeEpoch:Gc(Ee(t,"changeEpoch"))};case fe.AUTHENTICATOR_STATE_CREATE:return{$kind:"AuthenticatorStateCreate",AuthenticatorStateCreate:!0};case fe.AUTHENTICATOR_STATE_EXPIRE:{let n=Ee(t,"authenticatorStateExpire");return{$kind:"AuthenticatorStateExpire",AuthenticatorStateExpire:{minEpoch:K(n.minEpoch,"min epoch"),authenticatorObjectInitialSharedVersion:K(n.authenticatorObjectInitialSharedVersion,"authenticator object initial shared version")}}}case fe.RANDOMNESS_STATE_CREATE:return{$kind:"RandomnessStateCreate",RandomnessStateCreate:!0};case fe.DENY_LIST_STATE_CREATE:return{$kind:"DenyListStateCreate",DenyListStateCreate:!0};case fe.BRIDGE_STATE_CREATE:return{$kind:"BridgeStateCreate",BridgeStateCreate:{chainId:Ee(t,"bridgeChainId")}};case fe.BRIDGE_COMMITTEE_INIT:return{$kind:"BridgeCommitteeInit",BridgeCommitteeInit:Ee(t,"bridgeObjectVersion").toString()};case fe.STORE_EXECUTION_TIME_OBSERVATIONS:return{$kind:"StoreExecutionTimeObservations",StoreExecutionTimeObservations:bh(Ee(t,"executionTimeObservations"))};case fe.ACCUMULATOR_ROOT_CREATE:return{$kind:"AccumulatorRootCreate",AccumulatorRootCreate:!0};case fe.COIN_REGISTRY_CREATE:return{$kind:"CoinRegistryCreate",CoinRegistryCreate:!0};case fe.DISPLAY_REGISTRY_CREATE:return{$kind:"DisplayRegistryCreate",DisplayRegistryCreate:!0};case fe.ADDRESS_ALIAS_STATE_CREATE:return{$kind:"AddressAliasStateCreate",AddressAliasStateCreate:!0};case fe.WRITE_ACCUMULATOR_STORAGE_COST:return{$kind:"WriteAccumulatorStorageCost",WriteAccumulatorStorageCost:{storageCost:Ee(t,"storageCost").toString()}};case fe.FORWARDING_ADDRESS_REGISTRY_CREATE:return{$kind:"ForwardingAddressRegistryCreate",ForwardingAddressRegistryCreate:!0};default:throw new Error(`Unknown end-of-epoch transaction kind: ${e.kind}`)}}function Gc(e){return{epoch:K(e.epoch,"epoch"),protocolVersion:K(e.protocolVersion,"protocol version"),storageCharge:K(e.storageCharge,"storage charge"),computationCharge:K(e.computationCharge,"computation charge"),storageRebate:K(e.storageRebate,"storage rebate"),nonRefundableStorageFee:K(e.nonRefundableStorageFee,"non-refundable storage fee"),epochStartTimestampMs:Rt($(e.epochStartTimestamp,"epoch start timestamp")),systemPackages:e.systemPackages.map(t=>({version:K(t.version,"system package version"),modules:t.modules,dependencies:t.dependencies.map(n=>S(n))}))}}function yh(e,t){let n={epoch:K(t.epoch,"epoch"),round:K(t.round,"round"),commitTimestampMs:Rt($(t.commitTimestamp,"commit timestamp"))};if(e===ce.CONSENSUS_COMMIT_PROLOGUE_V1)return{$kind:"ConsensusCommitPrologue",ConsensusCommitPrologue:n};let r={...n,consensusCommitDigest:$(t.consensusCommitDigest,"consensus commit digest")};if(e===ce.CONSENSUS_COMMIT_PROLOGUE_V2)return{$kind:"ConsensusCommitPrologueV2",ConsensusCommitPrologueV2:r};let s={...r,subDagIndex:t.subDagIndex?.toString()??null,consensusDeterminedVersionAssignments:gh(t)};return e===ce.CONSENSUS_COMMIT_PROLOGUE_V3?{$kind:"ConsensusCommitPrologueV3",ConsensusCommitPrologueV3:s}:{$kind:"ConsensusCommitPrologueV4",ConsensusCommitPrologueV4:{...s,additionalStateDigest:$(t.additionalStateDigest,"additional state digest")}}}function gh(e){let t=$(e.consensusDeterminedVersionAssignments,"consensus determined version assignments"),n=s=>t.canceledTransactions.map(i=>({digest:$(i.digest,"canceled transaction digest"),assignments:i.versionAssignments.map(s)})),r=({objectId:s})=>S($(s,"object id"));switch(t.version){case 1:return{$kind:"CancelledTransactions",CancelledTransactions:n(s=>({objectId:r(s),version:K(s.version,"assigned version")}))};case 2:return{$kind:"CancelledTransactionsV2",CancelledTransactionsV2:n(s=>({objectId:r(s),startVersion:K(s.startVersion,"start version"),version:K(s.version,"assigned version")}))};default:throw new Error(`Unknown version assignments version: ${t.version}`)}}function bh(e){if(e.version!==1)throw new Error(`Unknown execution time observations version: ${e.version}`);return{$kind:"V1",V1:e.observations.map(t=>({key:Th(t),observations:t.validatorObservations.map(n=>{let r=$(n.duration,"observation duration");return{validator:$(n.validator,"validator"),duration:{secs:r.seconds.toString(),nanos:r.nanos}}})}))}}function Th(e){let t=Ti;switch(e.kind){case t.MOVE_ENTRY_POINT:{let n=$(e.moveEntryPoint,"move entry point");return{$kind:"MoveEntryPoint",MoveEntryPoint:{package:S($(n.package,"package")),module:$(n.module,"module"),function:$(n.function,"function"),typeArguments:n.typeArguments}}}case t.TRANSFER_OBJECTS:return{$kind:"TransferObjects",TransferObjects:!0};case t.SPLIT_COINS:return{$kind:"SplitCoins",SplitCoins:!0};case t.MERGE_COINS:return{$kind:"MergeCoins",MergeCoins:!0};case t.PUBLISH:return{$kind:"Publish",Publish:!0};case t.MAKE_MOVE_VECTOR:return{$kind:"MakeMoveVec",MakeMoveVec:!0};case t.UPGRADE:return{$kind:"Upgrade",Upgrade:!0};default:throw new Error(`Unknown execution time observation kind: ${e.kind}`)}}function $(e,t){if(e==null)throw new Error(`Transaction data is missing ${t}`);return e}function Ee(e,t){if(e?.oneofKind!==t)throw new Error(`Transaction data is missing ${t}`);return e[t]}function K(e,t){return $(e,t).toString()}var Ri=(function(e){return e.Failure="FAILURE",e.Success="SUCCESS",e})({}),Di=(function(e){return e.PersonalMessage="PERSONAL_MESSAGE",e.TransactionData="TRANSACTION_DATA",e})({}),_=class extends String{constructor(e,t){super(e),this.value=e,this.__meta__=t}toString(){return this.value}},Vk=new _(`
    fragment CHECKPOINT_FIELDS on Checkpoint {
  sequenceNumber
  digest
  timestamp
  epoch {
    epochId
  }
}
    `,{fragmentName:"CHECKPOINT_FIELDS"}),$k=new _(`
    fragment TRANSACTION_EVENT on Event {
  transactionModule {
    package {
      address
    }
    name
  }
  sender {
    address
  }
  contents {
    type {
      repr
    }
    bcs
    json
  }
}
    `,{fragmentName:"TRANSACTION_EVENT"}),Fk=new _(`
    fragment EVENT_FIELDS on Event {
  sequenceNumber
  transaction {
    digest
    effects {
      checkpoint {
        sequenceNumber
      }
    }
  }
  ...TRANSACTION_EVENT
}
    fragment TRANSACTION_EVENT on Event {
  transactionModule {
    package {
      address
    }
    name
  }
  sender {
    address
  }
  contents {
    type {
      repr
    }
    bcs
    json
  }
}`,{fragmentName:"EVENT_FIELDS"}),Gk=new _(`
    fragment OBJECT_OWNER_FIELDS on Owner {
  __typename
  ... on AddressOwner {
    address {
      address
    }
  }
  ... on ObjectOwner {
    address {
      address
    }
  }
  ... on Shared {
    initialSharedVersion
  }
  ... on ConsensusAddressOwner {
    startVersion
    address {
      address
    }
  }
}
    `,{fragmentName:"OBJECT_OWNER_FIELDS"}),zk=new _(`
    fragment OBJECT_FIELDS on Object {
  address
  digest
  version
  objectBcs @include(if: $includeObjectBcs)
  asMoveObject {
    contents {
      bcs @include(if: $includeContent)
      json @include(if: $includeJson)
      display @include(if: $includeDisplay) {
        output
        errors
      }
      type {
        repr
      }
    }
  }
  asMovePackage {
    __typename
  }
  owner {
    ...OBJECT_OWNER_FIELDS
  }
  previousTransaction @include(if: $includePreviousTransaction) {
    digest
  }
}
    fragment OBJECT_OWNER_FIELDS on Owner {
  __typename
  ... on AddressOwner {
    address {
      address
    }
  }
  ... on ObjectOwner {
    address {
      address
    }
  }
  ... on Shared {
    initialSharedVersion
  }
  ... on ConsensusAddressOwner {
    startVersion
    address {
      address
    }
  }
}`,{fragmentName:"OBJECT_FIELDS"}),Wk=new _(`
    fragment MOVE_OBJECT_FIELDS on MoveObject {
  address
  digest
  version
  objectBcs @include(if: $includeObjectBcs)
  contents {
    bcs @include(if: $includeContent)
    json @include(if: $includeJson)
    display @include(if: $includeDisplay) {
      output
      errors
    }
    type {
      repr
    }
  }
  owner {
    ...OBJECT_OWNER_FIELDS
  }
  previousTransaction @include(if: $includePreviousTransaction) {
    digest
  }
}
    fragment OBJECT_OWNER_FIELDS on Owner {
  __typename
  ... on AddressOwner {
    address {
      address
    }
  }
  ... on ObjectOwner {
    address {
      address
    }
  }
  ... on Shared {
    initialSharedVersion
  }
  ... on ConsensusAddressOwner {
    startVersion
    address {
      address
    }
  }
}`,{fragmentName:"MOVE_OBJECT_FIELDS"}),Jk=new _(`
    fragment STREAM_PAGE_INFO on PageInfo {
  hasNextPage
  hasPreviousPage
  startCursor
  endCursor
}
    `,{fragmentName:"STREAM_PAGE_INFO"}),qk=new _(`
    fragment TRANSACTION_OBJECT_CHANGE on ObjectChange {
  address
  outputState {
    asMoveObject {
      contents {
        type {
          repr
        }
      }
    }
  }
}
    `,{fragmentName:"TRANSACTION_OBJECT_CHANGE"}),Hk=new _(`
    fragment TRANSACTION_FIELDS on Transaction {
  digest
  sender {
    address
  }
  transactionJson @include(if: $includeTransaction)
  transactionBcs @include(if: $includeBcs)
  signatures {
    signatureBytes
  }
  effects {
    status
    timestamp
    checkpoint {
      sequenceNumber
    }
    executionError {
      message
      abortCode
      identifier
      constant
      sourceLineNumber
      instructionOffset
      module {
        name
        package {
          address
        }
      }
      function {
        name
      }
    }
    epoch {
      epochId
    }
    effectsBcs @include(if: $includeEffects)
    effectsJson @include(if: $includeObjectTypes)
    objectChanges(first: 50) @include(if: $includeObjectTypes) {
      nodes {
        ...TRANSACTION_OBJECT_CHANGE
      }
    }
    balanceChangesJson @include(if: $includeBalanceChanges)
    events(first: 50) @include(if: $includeEvents) {
      nodes {
        ...TRANSACTION_EVENT
      }
    }
  }
}
    fragment TRANSACTION_EVENT on Event {
  transactionModule {
    package {
      address
    }
    name
  }
  sender {
    address
  }
  contents {
    type {
      repr
    }
    bcs
    json
  }
}
fragment TRANSACTION_OBJECT_CHANGE on ObjectChange {
  address
  outputState {
    asMoveObject {
      contents {
        type {
          repr
        }
      }
    }
  }
}`,{fragmentName:"TRANSACTION_FIELDS"}),Xk=new _(`
    fragment CHECKPOINT_TRANSACTIONS_PAGE on TransactionConnection {
  pageInfo {
    hasNextPage
    endCursor
  }
  nodes {
    ...TRANSACTION_FIELDS
  }
}
    fragment TRANSACTION_FIELDS on Transaction {
  digest
  sender {
    address
  }
  transactionJson @include(if: $includeTransaction)
  transactionBcs @include(if: $includeBcs)
  signatures {
    signatureBytes
  }
  effects {
    status
    timestamp
    checkpoint {
      sequenceNumber
    }
    executionError {
      message
      abortCode
      identifier
      constant
      sourceLineNumber
      instructionOffset
      module {
        name
        package {
          address
        }
      }
      function {
        name
      }
    }
    epoch {
      epochId
    }
    effectsBcs @include(if: $includeEffects)
    effectsJson @include(if: $includeObjectTypes)
    objectChanges(first: 50) @include(if: $includeObjectTypes) {
      nodes {
        ...TRANSACTION_OBJECT_CHANGE
      }
    }
    balanceChangesJson @include(if: $includeBalanceChanges)
    events(first: 50) @include(if: $includeEvents) {
      nodes {
        ...TRANSACTION_EVENT
      }
    }
  }
}
fragment TRANSACTION_EVENT on Event {
  transactionModule {
    package {
      address
    }
    name
  }
  sender {
    address
  }
  contents {
    type {
      repr
    }
    bcs
    json
  }
}
fragment TRANSACTION_OBJECT_CHANGE on ObjectChange {
  address
  outputState {
    asMoveObject {
      contents {
        type {
          repr
        }
      }
    }
  }
}`,{fragmentName:"CHECKPOINT_TRANSACTIONS_PAGE"}),zc=new _(`
    query listCheckpoints($filter: CheckpointFilter, $first: Int, $after: String, $last: Int, $before: String) {
  checkpoints(
    filter: $filter
    first: $first
    after: $after
    last: $last
    before: $before
  ) {
    pageInfo {
      hasNextPage
      hasPreviousPage
      startCursor
      endCursor
    }
    edges {
      cursor
      node {
        ...CHECKPOINT_FIELDS
      }
    }
  }
}
    fragment CHECKPOINT_FIELDS on Checkpoint {
  sequenceNumber
  digest
  timestamp
  epoch {
    epochId
  }
}`),Wc=new _(`
    query getAllBalances($owner: SuiAddress!, $limit: Int, $cursor: String) {
  address(address: $owner) {
    balances(first: $limit, after: $cursor) {
      pageInfo {
        hasNextPage
        endCursor
      }
      nodes {
        coinType {
          repr
        }
        totalBalance
        addressBalance
      }
    }
  }
}
    `),Jc=new _(`
    query getBalance($owner: SuiAddress!, $coinType: String = "0x2::sui::SUI") {
  address(address: $owner) {
    balance(coinType: $coinType) {
      coinType {
        repr
      }
      totalBalance
      addressBalance
    }
  }
}
    `),qc=new _(`
    query getChainIdentifier {
  checkpoint(sequenceNumber: 0) {
    digest
  }
}
    `),Hc=new _(`
    query getCoinMetadata($coinType: String!) {
  coinMetadata(coinType: $coinType) {
    address
    decimals
    name
    symbol
    description
    iconUrl
  }
}
    `),Xc=new _(`
    query getCoins($owner: SuiAddress!, $first: Int, $cursor: String, $type: String = "0x2::coin::Coin<0x2::sui::SUI>") {
  address(address: $owner) {
    address
    objects(first: $first, after: $cursor, filter: { type: $type }) {
      pageInfo {
        hasNextPage
        endCursor
      }
      nodes {
        owner {
          ...OBJECT_OWNER_FIELDS
        }
        contents {
          json
          type {
            repr
          }
        }
        address
        version
        digest
      }
    }
  }
}
    fragment OBJECT_OWNER_FIELDS on Owner {
  __typename
  ... on AddressOwner {
    address {
      address
    }
  }
  ... on ObjectOwner {
    address {
      address
    }
  }
  ... on Shared {
    initialSharedVersion
  }
  ... on ConsensusAddressOwner {
    startVersion
    address {
      address
    }
  }
}`),Yc=new _(`
    query getCurrentSystemState {
  epoch {
    epochId
    referenceGasPrice
    startTimestamp
    protocolConfigs {
      protocolVersion
    }
    systemState {
      json
    }
  }
}
    `),Qc=new _(`
    query getDynamicFields($parentId: SuiAddress!, $first: Int, $cursor: String, $includeValue: Boolean = false) {
  address(address: $parentId) {
    dynamicFields(first: $first, after: $cursor) {
      pageInfo {
        hasNextPage
        endCursor
      }
      nodes {
        address
        name {
          bcs
          type {
            repr
          }
        }
        value {
          __typename
          ... on MoveValue {
            bcs @include(if: $includeValue)
            type {
              repr
            }
          }
          ... on MoveObject {
            address
            contents {
              bcs @include(if: $includeValue)
              type {
                repr
              }
            }
          }
        }
      }
    }
  }
}
    `),Zc=new _(`
    query getMoveFunction($package: SuiAddress!, $module: String!, $function: String!) {
  package(address: $package) {
    module(name: $module) {
      function(name: $function) {
        name
        visibility
        isEntry
        typeParameters {
          constraints
        }
        parameters {
          signature
        }
        return {
          signature
        }
      }
    }
  }
}
    `),Kc=new _(`
    query getProtocolConfig {
  epoch {
    protocolConfigs {
      protocolVersion
      featureFlags {
        key
        value
      }
      configs {
        key
        value
      }
    }
  }
}
    `),eu=new _(`
    query getReferenceGasPrice {
  epoch {
    referenceGasPrice
  }
}
    `),tu=new _(`
    query listEvents($filter: EventFilter, $first: Int, $after: String, $last: Int, $before: String) {
  events(
    filter: $filter
    first: $first
    after: $after
    last: $last
    before: $before
  ) {
    pageInfo {
      hasNextPage
      hasPreviousPage
      startCursor
      endCursor
    }
    edges {
      cursor
      node {
        ...EVENT_FIELDS
      }
    }
  }
}
    fragment EVENT_FIELDS on Event {
  sequenceNumber
  transaction {
    digest
    effects {
      checkpoint {
        sequenceNumber
      }
    }
  }
  ...TRANSACTION_EVENT
}
fragment TRANSACTION_EVENT on Event {
  transactionModule {
    package {
      address
    }
    name
  }
  sender {
    address
  }
  contents {
    type {
      repr
    }
    bcs
    json
  }
}`),nu=new _(`
    query defaultSuinsName($address: SuiAddress!) {
  address(address: $address) {
    defaultNameRecord {
      domain
    }
  }
}
    `),ru=new _(`
    query resolveNameServiceAddress($name: String!) {
  address(name: $name) {
    address
  }
}
    `),su=new _(`
    query getOwnedObjects($owner: SuiAddress!, $limit: Int, $cursor: String, $filter: ObjectFilter, $includeContent: Boolean = false, $includePreviousTransaction: Boolean = false, $includeObjectBcs: Boolean = false, $includeJson: Boolean = false, $includeDisplay: Boolean = false) {
  address(address: $owner) {
    objects(first: $limit, after: $cursor, filter: $filter) {
      pageInfo {
        hasNextPage
        endCursor
      }
      nodes {
        ...MOVE_OBJECT_FIELDS
      }
    }
  }
}
    fragment MOVE_OBJECT_FIELDS on MoveObject {
  address
  digest
  version
  objectBcs @include(if: $includeObjectBcs)
  contents {
    bcs @include(if: $includeContent)
    json @include(if: $includeJson)
    display @include(if: $includeDisplay) {
      output
      errors
    }
    type {
      repr
    }
  }
  owner {
    ...OBJECT_OWNER_FIELDS
  }
  previousTransaction @include(if: $includePreviousTransaction) {
    digest
  }
}
fragment OBJECT_OWNER_FIELDS on Owner {
  __typename
  ... on AddressOwner {
    address {
      address
    }
  }
  ... on ObjectOwner {
    address {
      address
    }
  }
  ... on Shared {
    initialSharedVersion
  }
  ... on ConsensusAddressOwner {
    startVersion
    address {
      address
    }
  }
}`),iu=new _(`
    query multiGetObjects($objectKeys: [ObjectKey!]!, $includeContent: Boolean = false, $includePreviousTransaction: Boolean = false, $includeObjectBcs: Boolean = false, $includeJson: Boolean = false, $includeDisplay: Boolean = false) {
  multiGetObjects(keys: $objectKeys) {
    ...OBJECT_FIELDS
  }
}
    fragment OBJECT_FIELDS on Object {
  address
  digest
  version
  objectBcs @include(if: $includeObjectBcs)
  asMoveObject {
    contents {
      bcs @include(if: $includeContent)
      json @include(if: $includeJson)
      display @include(if: $includeDisplay) {
        output
        errors
      }
      type {
        repr
      }
    }
  }
  asMovePackage {
    __typename
  }
  owner {
    ...OBJECT_OWNER_FIELDS
  }
  previousTransaction @include(if: $includePreviousTransaction) {
    digest
  }
}
fragment OBJECT_OWNER_FIELDS on Owner {
  __typename
  ... on AddressOwner {
    address {
      address
    }
  }
  ... on ObjectOwner {
    address {
      address
    }
  }
  ... on Shared {
    initialSharedVersion
  }
  ... on ConsensusAddressOwner {
    startVersion
    address {
      address
    }
  }
}`),ou=new _(`
    query ledgerStreamState {
  chainIdentifier
  checkpoint {
    sequenceNumber
  }
}
    `),au=new _(`
    query scanCheckpoints($filter: CheckpointFilter, $first: Int, $after: String, $last: Int, $before: String) {
  checkpoint {
    sequenceNumber
  }
  checkpoints(
    filter: $filter
    first: $first
    after: $after
    last: $last
    before: $before
  ) {
    pageInfo {
      ...STREAM_PAGE_INFO
    }
    edges {
      cursor
      node {
        ...CHECKPOINT_FIELDS
      }
    }
  }
}
    fragment CHECKPOINT_FIELDS on Checkpoint {
  sequenceNumber
  digest
  timestamp
  epoch {
    epochId
  }
}
fragment STREAM_PAGE_INFO on PageInfo {
  hasNextPage
  hasPreviousPage
  startCursor
  endCursor
}`),cu=new _(`
    subscription subscribeCheckpoints($after: String, $afterCheckpoint: UInt53) {
  checkpoints(after: $after, afterCheckpoint: $afterCheckpoint) {
    cursor
    node {
      ...CHECKPOINT_FIELDS
    }
  }
}
    fragment CHECKPOINT_FIELDS on Checkpoint {
  sequenceNumber
  digest
  timestamp
  epoch {
    epochId
  }
}`),uu=new _(`
    query scanEvents($filter: EventFilter, $first: Int, $after: String, $last: Int, $before: String) {
  checkpoint {
    sequenceNumber
  }
  events(
    filter: $filter
    first: $first
    after: $after
    last: $last
    before: $before
  ) {
    pageInfo {
      ...STREAM_PAGE_INFO
    }
    edges {
      cursor
      node {
        ...EVENT_FIELDS
      }
    }
  }
}
    fragment EVENT_FIELDS on Event {
  sequenceNumber
  transaction {
    digest
    effects {
      checkpoint {
        sequenceNumber
      }
    }
  }
  ...TRANSACTION_EVENT
}
fragment STREAM_PAGE_INFO on PageInfo {
  hasNextPage
  hasPreviousPage
  startCursor
  endCursor
}
fragment TRANSACTION_EVENT on Event {
  transactionModule {
    package {
      address
    }
    name
  }
  sender {
    address
  }
  contents {
    type {
      repr
    }
    bcs
    json
  }
}`),lu=new _(`
    subscription subscribeEvents($filter: EventFilter, $after: String) {
  events(filter: $filter, after: $after, progress: true) {
    cursor
    node {
      ...EVENT_FIELDS
    }
  }
}
    fragment EVENT_FIELDS on Event {
  sequenceNumber
  transaction {
    digest
    effects {
      checkpoint {
        sequenceNumber
      }
    }
  }
  ...TRANSACTION_EVENT
}
fragment TRANSACTION_EVENT on Event {
  transactionModule {
    package {
      address
    }
    name
  }
  sender {
    address
  }
  contents {
    type {
      repr
    }
    bcs
    json
  }
}`),fu=new _(`
    query scanTransactions($filter: TransactionFilter, $first: Int, $after: String, $last: Int, $before: String, $includeTransaction: Boolean = false, $includeEffects: Boolean = false, $includeEvents: Boolean = false, $includeBalanceChanges: Boolean = false, $includeObjectTypes: Boolean = false, $includeBcs: Boolean = false) {
  checkpoint {
    sequenceNumber
  }
  transactions(
    filter: $filter
    first: $first
    after: $after
    last: $last
    before: $before
  ) {
    pageInfo {
      ...STREAM_PAGE_INFO
    }
    edges {
      cursor
      node {
        ...TRANSACTION_FIELDS
      }
    }
  }
}
    fragment STREAM_PAGE_INFO on PageInfo {
  hasNextPage
  hasPreviousPage
  startCursor
  endCursor
}
fragment TRANSACTION_FIELDS on Transaction {
  digest
  sender {
    address
  }
  transactionJson @include(if: $includeTransaction)
  transactionBcs @include(if: $includeBcs)
  signatures {
    signatureBytes
  }
  effects {
    status
    timestamp
    checkpoint {
      sequenceNumber
    }
    executionError {
      message
      abortCode
      identifier
      constant
      sourceLineNumber
      instructionOffset
      module {
        name
        package {
          address
        }
      }
      function {
        name
      }
    }
    epoch {
      epochId
    }
    effectsBcs @include(if: $includeEffects)
    effectsJson @include(if: $includeObjectTypes)
    objectChanges(first: 50) @include(if: $includeObjectTypes) {
      nodes {
        ...TRANSACTION_OBJECT_CHANGE
      }
    }
    balanceChangesJson @include(if: $includeBalanceChanges)
    events(first: 50) @include(if: $includeEvents) {
      nodes {
        ...TRANSACTION_EVENT
      }
    }
  }
}
fragment TRANSACTION_EVENT on Event {
  transactionModule {
    package {
      address
    }
    name
  }
  sender {
    address
  }
  contents {
    type {
      repr
    }
    bcs
    json
  }
}
fragment TRANSACTION_OBJECT_CHANGE on ObjectChange {
  address
  outputState {
    asMoveObject {
      contents {
        type {
          repr
        }
      }
    }
  }
}`),du=new _(`
    subscription subscribeTransactions($filter: TransactionFilter, $after: String, $includeTransaction: Boolean = false, $includeEffects: Boolean = false, $includeEvents: Boolean = false, $includeBalanceChanges: Boolean = false, $includeObjectTypes: Boolean = false, $includeBcs: Boolean = false) {
  transactions(filter: $filter, after: $after, progress: true) {
    cursor
    node {
      ...TRANSACTION_FIELDS
    }
  }
}
    fragment TRANSACTION_FIELDS on Transaction {
  digest
  sender {
    address
  }
  transactionJson @include(if: $includeTransaction)
  transactionBcs @include(if: $includeBcs)
  signatures {
    signatureBytes
  }
  effects {
    status
    timestamp
    checkpoint {
      sequenceNumber
    }
    executionError {
      message
      abortCode
      identifier
      constant
      sourceLineNumber
      instructionOffset
      module {
        name
        package {
          address
        }
      }
      function {
        name
      }
    }
    epoch {
      epochId
    }
    effectsBcs @include(if: $includeEffects)
    effectsJson @include(if: $includeObjectTypes)
    objectChanges(first: 50) @include(if: $includeObjectTypes) {
      nodes {
        ...TRANSACTION_OBJECT_CHANGE
      }
    }
    balanceChangesJson @include(if: $includeBalanceChanges)
    events(first: 50) @include(if: $includeEvents) {
      nodes {
        ...TRANSACTION_EVENT
      }
    }
  }
}
fragment TRANSACTION_EVENT on Event {
  transactionModule {
    package {
      address
    }
    name
  }
  sender {
    address
  }
  contents {
    type {
      repr
    }
    bcs
    json
  }
}
fragment TRANSACTION_OBJECT_CHANGE on ObjectChange {
  address
  outputState {
    asMoveObject {
      contents {
        type {
          repr
        }
      }
    }
  }
}`),pu=new _(`
    query scanCheckpointsWithTransactions($filter: CheckpointFilter, $first: Int, $after: String, $last: Int, $before: String, $includeTransaction: Boolean = false, $includeEffects: Boolean = false, $includeEvents: Boolean = false, $includeBalanceChanges: Boolean = false, $includeObjectTypes: Boolean = false, $includeBcs: Boolean = false) {
  checkpoint {
    sequenceNumber
  }
  checkpoints(
    filter: $filter
    first: $first
    after: $after
    last: $last
    before: $before
  ) {
    pageInfo {
      ...STREAM_PAGE_INFO
    }
    edges {
      cursor
      node {
        ...CHECKPOINT_FIELDS
        transactions(first: 50) {
          ...CHECKPOINT_TRANSACTIONS_PAGE
        }
      }
    }
  }
}
    fragment CHECKPOINT_FIELDS on Checkpoint {
  sequenceNumber
  digest
  timestamp
  epoch {
    epochId
  }
}
fragment STREAM_PAGE_INFO on PageInfo {
  hasNextPage
  hasPreviousPage
  startCursor
  endCursor
}
fragment CHECKPOINT_TRANSACTIONS_PAGE on TransactionConnection {
  pageInfo {
    hasNextPage
    endCursor
  }
  nodes {
    ...TRANSACTION_FIELDS
  }
}
fragment TRANSACTION_FIELDS on Transaction {
  digest
  sender {
    address
  }
  transactionJson @include(if: $includeTransaction)
  transactionBcs @include(if: $includeBcs)
  signatures {
    signatureBytes
  }
  effects {
    status
    timestamp
    checkpoint {
      sequenceNumber
    }
    executionError {
      message
      abortCode
      identifier
      constant
      sourceLineNumber
      instructionOffset
      module {
        name
        package {
          address
        }
      }
      function {
        name
      }
    }
    epoch {
      epochId
    }
    effectsBcs @include(if: $includeEffects)
    effectsJson @include(if: $includeObjectTypes)
    objectChanges(first: 50) @include(if: $includeObjectTypes) {
      nodes {
        ...TRANSACTION_OBJECT_CHANGE
      }
    }
    balanceChangesJson @include(if: $includeBalanceChanges)
    events(first: 50) @include(if: $includeEvents) {
      nodes {
        ...TRANSACTION_EVENT
      }
    }
  }
}
fragment TRANSACTION_EVENT on Event {
  transactionModule {
    package {
      address
    }
    name
  }
  sender {
    address
  }
  contents {
    type {
      repr
    }
    bcs
    json
  }
}
fragment TRANSACTION_OBJECT_CHANGE on ObjectChange {
  address
  outputState {
    asMoveObject {
      contents {
        type {
          repr
        }
      }
    }
  }
}`),mu=new _(`
    subscription subscribeCheckpointsWithTransactions($after: String, $afterCheckpoint: UInt53, $includeTransaction: Boolean = false, $includeEffects: Boolean = false, $includeEvents: Boolean = false, $includeBalanceChanges: Boolean = false, $includeObjectTypes: Boolean = false, $includeBcs: Boolean = false) {
  checkpoints(after: $after, afterCheckpoint: $afterCheckpoint) {
    cursor
    node {
      ...CHECKPOINT_FIELDS
      transactions(first: 50) {
        ...CHECKPOINT_TRANSACTIONS_PAGE
      }
    }
  }
}
    fragment CHECKPOINT_FIELDS on Checkpoint {
  sequenceNumber
  digest
  timestamp
  epoch {
    epochId
  }
}
fragment CHECKPOINT_TRANSACTIONS_PAGE on TransactionConnection {
  pageInfo {
    hasNextPage
    endCursor
  }
  nodes {
    ...TRANSACTION_FIELDS
  }
}
fragment TRANSACTION_FIELDS on Transaction {
  digest
  sender {
    address
  }
  transactionJson @include(if: $includeTransaction)
  transactionBcs @include(if: $includeBcs)
  signatures {
    signatureBytes
  }
  effects {
    status
    timestamp
    checkpoint {
      sequenceNumber
    }
    executionError {
      message
      abortCode
      identifier
      constant
      sourceLineNumber
      instructionOffset
      module {
        name
        package {
          address
        }
      }
      function {
        name
      }
    }
    epoch {
      epochId
    }
    effectsBcs @include(if: $includeEffects)
    effectsJson @include(if: $includeObjectTypes)
    objectChanges(first: 50) @include(if: $includeObjectTypes) {
      nodes {
        ...TRANSACTION_OBJECT_CHANGE
      }
    }
    balanceChangesJson @include(if: $includeBalanceChanges)
    events(first: 50) @include(if: $includeEvents) {
      nodes {
        ...TRANSACTION_EVENT
      }
    }
  }
}
fragment TRANSACTION_EVENT on Event {
  transactionModule {
    package {
      address
    }
    name
  }
  sender {
    address
  }
  contents {
    type {
      repr
    }
    bcs
    json
  }
}
fragment TRANSACTION_OBJECT_CHANGE on ObjectChange {
  address
  outputState {
    asMoveObject {
      contents {
        type {
          repr
        }
      }
    }
  }
}`),hu=new _(`
    query checkpointTransactions($atCheckpoint: UInt53!, $after: String, $includeTransaction: Boolean = false, $includeEffects: Boolean = false, $includeEvents: Boolean = false, $includeBalanceChanges: Boolean = false, $includeObjectTypes: Boolean = false, $includeBcs: Boolean = false) {
  checkpoint {
    sequenceNumber
  }
  transactions(filter: { atCheckpoint: $atCheckpoint }, first: 50, after: $after) {
    ...CHECKPOINT_TRANSACTIONS_PAGE
  }
}
    fragment CHECKPOINT_TRANSACTIONS_PAGE on TransactionConnection {
  pageInfo {
    hasNextPage
    endCursor
  }
  nodes {
    ...TRANSACTION_FIELDS
  }
}
fragment TRANSACTION_FIELDS on Transaction {
  digest
  sender {
    address
  }
  transactionJson @include(if: $includeTransaction)
  transactionBcs @include(if: $includeBcs)
  signatures {
    signatureBytes
  }
  effects {
    status
    timestamp
    checkpoint {
      sequenceNumber
    }
    executionError {
      message
      abortCode
      identifier
      constant
      sourceLineNumber
      instructionOffset
      module {
        name
        package {
          address
        }
      }
      function {
        name
      }
    }
    epoch {
      epochId
    }
    effectsBcs @include(if: $includeEffects)
    effectsJson @include(if: $includeObjectTypes)
    objectChanges(first: 50) @include(if: $includeObjectTypes) {
      nodes {
        ...TRANSACTION_OBJECT_CHANGE
      }
    }
    balanceChangesJson @include(if: $includeBalanceChanges)
    events(first: 50) @include(if: $includeEvents) {
      nodes {
        ...TRANSACTION_EVENT
      }
    }
  }
}
fragment TRANSACTION_EVENT on Event {
  transactionModule {
    package {
      address
    }
    name
  }
  sender {
    address
  }
  contents {
    type {
      repr
    }
    bcs
    json
  }
}
fragment TRANSACTION_OBJECT_CHANGE on ObjectChange {
  address
  outputState {
    asMoveObject {
      contents {
        type {
          repr
        }
      }
    }
  }
}`),yu=new _(`
    query simulateTransaction($transaction: JSON!, $includeTransaction: Boolean = false, $includeEffects: Boolean = false, $includeEvents: Boolean = false, $includeBalanceChanges: Boolean = false, $includeObjectTypes: Boolean = false, $includeCommandResults: Boolean = false, $includeBcs: Boolean = false, $doGasSelection: Boolean = false, $checksEnabled: Boolean = true) {
  simulateTransaction(
    transaction: $transaction
    doGasSelection: $doGasSelection
    checksEnabled: $checksEnabled
  ) {
    effects {
      transaction {
        ...TRANSACTION_FIELDS
        effects {
          gasEffects {
            gasObject {
              address
            }
          }
        }
      }
    }
    outputs @include(if: $includeCommandResults) {
      returnValues {
        value {
          bcs
        }
      }
      mutatedReferences {
        value {
          bcs
        }
      }
    }
  }
}
    fragment TRANSACTION_FIELDS on Transaction {
  digest
  sender {
    address
  }
  transactionJson @include(if: $includeTransaction)
  transactionBcs @include(if: $includeBcs)
  signatures {
    signatureBytes
  }
  effects {
    status
    timestamp
    checkpoint {
      sequenceNumber
    }
    executionError {
      message
      abortCode
      identifier
      constant
      sourceLineNumber
      instructionOffset
      module {
        name
        package {
          address
        }
      }
      function {
        name
      }
    }
    epoch {
      epochId
    }
    effectsBcs @include(if: $includeEffects)
    effectsJson @include(if: $includeObjectTypes)
    objectChanges(first: 50) @include(if: $includeObjectTypes) {
      nodes {
        ...TRANSACTION_OBJECT_CHANGE
      }
    }
    balanceChangesJson @include(if: $includeBalanceChanges)
    events(first: 50) @include(if: $includeEvents) {
      nodes {
        ...TRANSACTION_EVENT
      }
    }
  }
}
fragment TRANSACTION_EVENT on Event {
  transactionModule {
    package {
      address
    }
    name
  }
  sender {
    address
  }
  contents {
    type {
      repr
    }
    bcs
    json
  }
}
fragment TRANSACTION_OBJECT_CHANGE on ObjectChange {
  address
  outputState {
    asMoveObject {
      contents {
        type {
          repr
        }
      }
    }
  }
}`),gu=new _(`
    mutation executeTransaction($transactionDataBcs: Base64!, $signatures: [Base64!]!, $includeTransaction: Boolean = false, $includeEffects: Boolean = false, $includeEvents: Boolean = false, $includeBalanceChanges: Boolean = false, $includeObjectTypes: Boolean = false, $includeBcs: Boolean = false) {
  executeTransaction(
    transactionDataBcs: $transactionDataBcs
    signatures: $signatures
  ) {
    effects {
      transaction {
        ...TRANSACTION_FIELDS
      }
    }
  }
}
    fragment TRANSACTION_FIELDS on Transaction {
  digest
  sender {
    address
  }
  transactionJson @include(if: $includeTransaction)
  transactionBcs @include(if: $includeBcs)
  signatures {
    signatureBytes
  }
  effects {
    status
    timestamp
    checkpoint {
      sequenceNumber
    }
    executionError {
      message
      abortCode
      identifier
      constant
      sourceLineNumber
      instructionOffset
      module {
        name
        package {
          address
        }
      }
      function {
        name
      }
    }
    epoch {
      epochId
    }
    effectsBcs @include(if: $includeEffects)
    effectsJson @include(if: $includeObjectTypes)
    objectChanges(first: 50) @include(if: $includeObjectTypes) {
      nodes {
        ...TRANSACTION_OBJECT_CHANGE
      }
    }
    balanceChangesJson @include(if: $includeBalanceChanges)
    events(first: 50) @include(if: $includeEvents) {
      nodes {
        ...TRANSACTION_EVENT
      }
    }
  }
}
fragment TRANSACTION_EVENT on Event {
  transactionModule {
    package {
      address
    }
    name
  }
  sender {
    address
  }
  contents {
    type {
      repr
    }
    bcs
    json
  }
}
fragment TRANSACTION_OBJECT_CHANGE on ObjectChange {
  address
  outputState {
    asMoveObject {
      contents {
        type {
          repr
        }
      }
    }
  }
}`),bu=new _(`
    query getTransactionBlock($digest: String!, $includeTransaction: Boolean = false, $includeEffects: Boolean = false, $includeEvents: Boolean = false, $includeBalanceChanges: Boolean = false, $includeObjectTypes: Boolean = false, $includeBcs: Boolean = false) {
  transaction(digest: $digest) {
    ...TRANSACTION_FIELDS
  }
}
    fragment TRANSACTION_FIELDS on Transaction {
  digest
  sender {
    address
  }
  transactionJson @include(if: $includeTransaction)
  transactionBcs @include(if: $includeBcs)
  signatures {
    signatureBytes
  }
  effects {
    status
    timestamp
    checkpoint {
      sequenceNumber
    }
    executionError {
      message
      abortCode
      identifier
      constant
      sourceLineNumber
      instructionOffset
      module {
        name
        package {
          address
        }
      }
      function {
        name
      }
    }
    epoch {
      epochId
    }
    effectsBcs @include(if: $includeEffects)
    effectsJson @include(if: $includeObjectTypes)
    objectChanges(first: 50) @include(if: $includeObjectTypes) {
      nodes {
        ...TRANSACTION_OBJECT_CHANGE
      }
    }
    balanceChangesJson @include(if: $includeBalanceChanges)
    events(first: 50) @include(if: $includeEvents) {
      nodes {
        ...TRANSACTION_EVENT
      }
    }
  }
}
fragment TRANSACTION_EVENT on Event {
  transactionModule {
    package {
      address
    }
    name
  }
  sender {
    address
  }
  contents {
    type {
      repr
    }
    bcs
    json
  }
}
fragment TRANSACTION_OBJECT_CHANGE on ObjectChange {
  address
  outputState {
    asMoveObject {
      contents {
        type {
          repr
        }
      }
    }
  }
}`),Tu=new _(`
    query listTransactions($filter: TransactionFilter, $first: Int, $after: String, $last: Int, $before: String, $includeTransaction: Boolean = false, $includeEffects: Boolean = false, $includeEvents: Boolean = false, $includeBalanceChanges: Boolean = false, $includeObjectTypes: Boolean = false, $includeBcs: Boolean = false) {
  transactions(
    filter: $filter
    first: $first
    after: $after
    last: $last
    before: $before
  ) {
    pageInfo {
      hasNextPage
      hasPreviousPage
      startCursor
      endCursor
    }
    edges {
      cursor
      node {
        ...TRANSACTION_FIELDS
      }
    }
  }
}
    fragment TRANSACTION_FIELDS on Transaction {
  digest
  sender {
    address
  }
  transactionJson @include(if: $includeTransaction)
  transactionBcs @include(if: $includeBcs)
  signatures {
    signatureBytes
  }
  effects {
    status
    timestamp
    checkpoint {
      sequenceNumber
    }
    executionError {
      message
      abortCode
      identifier
      constant
      sourceLineNumber
      instructionOffset
      module {
        name
        package {
          address
        }
      }
      function {
        name
      }
    }
    epoch {
      epochId
    }
    effectsBcs @include(if: $includeEffects)
    effectsJson @include(if: $includeObjectTypes)
    objectChanges(first: 50) @include(if: $includeObjectTypes) {
      nodes {
        ...TRANSACTION_OBJECT_CHANGE
      }
    }
    balanceChangesJson @include(if: $includeBalanceChanges)
    events(first: 50) @include(if: $includeEvents) {
      nodes {
        ...TRANSACTION_EVENT
      }
    }
  }
}
fragment TRANSACTION_EVENT on Event {
  transactionModule {
    package {
      address
    }
    name
  }
  sender {
    address
  }
  contents {
    type {
      repr
    }
    bcs
    json
  }
}
fragment TRANSACTION_OBJECT_CHANGE on ObjectChange {
  address
  outputState {
    asMoveObject {
      contents {
        type {
          repr
        }
      }
    }
  }
}`),Mr=new _(`
    query getTransactionObjectChanges($digest: String!, $after: String) {
  transaction(digest: $digest) {
    effects {
      objectChanges(first: 50, after: $after) {
        pageInfo {
          hasNextPage
          endCursor
        }
        nodes {
          ...TRANSACTION_OBJECT_CHANGE
        }
      }
    }
  }
}
    fragment TRANSACTION_OBJECT_CHANGE on ObjectChange {
  address
  outputState {
    asMoveObject {
      contents {
        type {
          repr
        }
      }
    }
  }
}`),Pr=new _(`
    query getTransactionEvents($digest: String!, $after: String) {
  transaction(digest: $digest) {
    effects {
      events(first: 50, after: $after) {
        pageInfo {
          hasNextPage
          endCursor
        }
        nodes {
          ...TRANSACTION_EVENT
        }
      }
    }
  }
}
    fragment TRANSACTION_EVENT on Event {
  transactionModule {
    package {
      address
    }
    name
  }
  sender {
    address
  }
  contents {
    type {
      repr
    }
    bcs
    json
  }
}`),vu=new _(`
    query resolveTransaction($transaction: JSON!, $doGasSelection: Boolean = true, $checksEnabled: Boolean = true) {
  simulateTransaction(
    transaction: $transaction
    doGasSelection: $doGasSelection
    checksEnabled: $checksEnabled
  ) {
    effects {
      transaction {
        transactionBcs
        effects {
          epoch {
            epochId
          }
          status
          executionError {
            message
            abortCode
            identifier
            constant
            sourceLineNumber
            instructionOffset
            module {
              name
              package {
                address
              }
            }
            function {
              name
            }
          }
        }
      }
    }
  }
}
    `),wu=new _(`
    query verifySignature($message: Base64!, $signature: Base64!, $intentScope: IntentScope!, $author: SuiAddress!, $checkAddressAliases: Boolean) {
  verifySignature(
    message: $message
    signature: $signature
    intentScope: $intentScope
    author: $author
    checkAddressAliases: $checkAddressAliases
  ) {
    success
  }
}
    `);async function Eu({transactionData:e,client:t,epoch:n,originalTransactionData:r,isTransactionKindOnly:s,doGasSelection:i}){if(s||i||r.expiration||r.gasData.payment?.length!==0||e.expiration&&e.expiration.$kind!=="None")return;let[{chainIdentifier:o},a]=await Promise.all([t.core.getChainIdentifier(),n==null?t.core.getCurrentSystemState():null]),c=BigInt(n??a.systemState.epoch);e.expiration={$kind:"ValidDuring",ValidDuring:{minEpoch:String(c),maxEpoch:String(c+1n),minTimestamp:null,maxTimestamp:null,chain:o,nonce:Math.random()*4294967296>>>0}}}var vh=class extends b{constructor(){super("sui.rpc.v2.BalanceChange",[{no:1,name:"address",kind:"scalar",opt:!0,T:9},{no:2,name:"coin_type",kind:"scalar",opt:!0,T:9},{no:3,name:"amount",kind:"scalar",opt:!0,T:9}])}},ku=new vh;var wh=class extends b{constructor(){super("sui.rpc.v2.GasCostSummary",[{no:1,name:"computation_cost",kind:"scalar",opt:!0,T:4,L:0},{no:2,name:"storage_cost",kind:"scalar",opt:!0,T:4,L:0},{no:3,name:"storage_rebate",kind:"scalar",opt:!0,T:4,L:0},{no:4,name:"non_refundable_storage_fee",kind:"scalar",opt:!0,T:4,L:0}])}},Su=new wh;var Eh=(function(e){return e[e.EXECUTION_ERROR_KIND_UNKNOWN=0]="EXECUTION_ERROR_KIND_UNKNOWN",e[e.INSUFFICIENT_GAS=1]="INSUFFICIENT_GAS",e[e.INVALID_GAS_OBJECT=2]="INVALID_GAS_OBJECT",e[e.INVARIANT_VIOLATION=3]="INVARIANT_VIOLATION",e[e.FEATURE_NOT_YET_SUPPORTED=4]="FEATURE_NOT_YET_SUPPORTED",e[e.OBJECT_TOO_BIG=5]="OBJECT_TOO_BIG",e[e.PACKAGE_TOO_BIG=6]="PACKAGE_TOO_BIG",e[e.CIRCULAR_OBJECT_OWNERSHIP=7]="CIRCULAR_OBJECT_OWNERSHIP",e[e.INSUFFICIENT_COIN_BALANCE=8]="INSUFFICIENT_COIN_BALANCE",e[e.COIN_BALANCE_OVERFLOW=9]="COIN_BALANCE_OVERFLOW",e[e.PUBLISH_ERROR_NON_ZERO_ADDRESS=10]="PUBLISH_ERROR_NON_ZERO_ADDRESS",e[e.SUI_MOVE_VERIFICATION_ERROR=11]="SUI_MOVE_VERIFICATION_ERROR",e[e.MOVE_PRIMITIVE_RUNTIME_ERROR=12]="MOVE_PRIMITIVE_RUNTIME_ERROR",e[e.MOVE_ABORT=13]="MOVE_ABORT",e[e.VM_VERIFICATION_OR_DESERIALIZATION_ERROR=14]="VM_VERIFICATION_OR_DESERIALIZATION_ERROR",e[e.VM_INVARIANT_VIOLATION=15]="VM_INVARIANT_VIOLATION",e[e.FUNCTION_NOT_FOUND=16]="FUNCTION_NOT_FOUND",e[e.ARITY_MISMATCH=17]="ARITY_MISMATCH",e[e.TYPE_ARITY_MISMATCH=18]="TYPE_ARITY_MISMATCH",e[e.NON_ENTRY_FUNCTION_INVOKED=19]="NON_ENTRY_FUNCTION_INVOKED",e[e.COMMAND_ARGUMENT_ERROR=20]="COMMAND_ARGUMENT_ERROR",e[e.TYPE_ARGUMENT_ERROR=21]="TYPE_ARGUMENT_ERROR",e[e.UNUSED_VALUE_WITHOUT_DROP=22]="UNUSED_VALUE_WITHOUT_DROP",e[e.INVALID_PUBLIC_FUNCTION_RETURN_TYPE=23]="INVALID_PUBLIC_FUNCTION_RETURN_TYPE",e[e.INVALID_TRANSFER_OBJECT=24]="INVALID_TRANSFER_OBJECT",e[e.EFFECTS_TOO_LARGE=25]="EFFECTS_TOO_LARGE",e[e.PUBLISH_UPGRADE_MISSING_DEPENDENCY=26]="PUBLISH_UPGRADE_MISSING_DEPENDENCY",e[e.PUBLISH_UPGRADE_DEPENDENCY_DOWNGRADE=27]="PUBLISH_UPGRADE_DEPENDENCY_DOWNGRADE",e[e.PACKAGE_UPGRADE_ERROR=28]="PACKAGE_UPGRADE_ERROR",e[e.WRITTEN_OBJECTS_TOO_LARGE=29]="WRITTEN_OBJECTS_TOO_LARGE",e[e.CERTIFICATE_DENIED=30]="CERTIFICATE_DENIED",e[e.SUI_MOVE_VERIFICATION_TIMEDOUT=31]="SUI_MOVE_VERIFICATION_TIMEDOUT",e[e.CONSENSUS_OBJECT_OPERATION_NOT_ALLOWED=32]="CONSENSUS_OBJECT_OPERATION_NOT_ALLOWED",e[e.INPUT_OBJECT_DELETED=33]="INPUT_OBJECT_DELETED",e[e.EXECUTION_CANCELED_DUE_TO_CONSENSUS_OBJECT_CONGESTION=34]="EXECUTION_CANCELED_DUE_TO_CONSENSUS_OBJECT_CONGESTION",e[e.ADDRESS_DENIED_FOR_COIN=35]="ADDRESS_DENIED_FOR_COIN",e[e.COIN_TYPE_GLOBAL_PAUSE=36]="COIN_TYPE_GLOBAL_PAUSE",e[e.EXECUTION_CANCELED_DUE_TO_RANDOMNESS_UNAVAILABLE=37]="EXECUTION_CANCELED_DUE_TO_RANDOMNESS_UNAVAILABLE",e[e.MOVE_VECTOR_ELEM_TOO_BIG=38]="MOVE_VECTOR_ELEM_TOO_BIG",e[e.MOVE_RAW_VALUE_TOO_BIG=39]="MOVE_RAW_VALUE_TOO_BIG",e[e.INVALID_LINKAGE=40]="INVALID_LINKAGE",e[e.INSUFFICIENT_FUNDS_FOR_WITHDRAW=41]="INSUFFICIENT_FUNDS_FOR_WITHDRAW",e[e.NON_EXCLUSIVE_WRITE_INPUT_OBJECT_MODIFIED=42]="NON_EXCLUSIVE_WRITE_INPUT_OBJECT_MODIFIED",e[e.TRANSACTION_EXPIRED=43]="TRANSACTION_EXPIRED",e})({}),kh=(function(e){return e[e.COMMAND_ARGUMENT_ERROR_KIND_UNKNOWN=0]="COMMAND_ARGUMENT_ERROR_KIND_UNKNOWN",e[e.TYPE_MISMATCH=1]="TYPE_MISMATCH",e[e.INVALID_BCS_BYTES=2]="INVALID_BCS_BYTES",e[e.INVALID_USAGE_OF_PURE_ARGUMENT=3]="INVALID_USAGE_OF_PURE_ARGUMENT",e[e.INVALID_ARGUMENT_TO_PRIVATE_ENTRY_FUNCTION=4]="INVALID_ARGUMENT_TO_PRIVATE_ENTRY_FUNCTION",e[e.INDEX_OUT_OF_BOUNDS=5]="INDEX_OUT_OF_BOUNDS",e[e.SECONDARY_INDEX_OUT_OF_BOUNDS=6]="SECONDARY_INDEX_OUT_OF_BOUNDS",e[e.INVALID_RESULT_ARITY=7]="INVALID_RESULT_ARITY",e[e.INVALID_GAS_COIN_USAGE=8]="INVALID_GAS_COIN_USAGE",e[e.INVALID_VALUE_USAGE=9]="INVALID_VALUE_USAGE",e[e.INVALID_OBJECT_BY_VALUE=10]="INVALID_OBJECT_BY_VALUE",e[e.INVALID_OBJECT_BY_MUT_REF=11]="INVALID_OBJECT_BY_MUT_REF",e[e.CONSENSUS_OBJECT_OPERATION_NOT_ALLOWED=12]="CONSENSUS_OBJECT_OPERATION_NOT_ALLOWED",e[e.INVALID_ARGUMENT_ARITY=13]="INVALID_ARGUMENT_ARITY",e[e.INVALID_TRANSFER_OBJECT=14]="INVALID_TRANSFER_OBJECT",e[e.INVALID_MAKE_MOVE_VEC_NON_OBJECT_ARGUMENT=15]="INVALID_MAKE_MOVE_VEC_NON_OBJECT_ARGUMENT",e[e.ARGUMENT_WITHOUT_VALUE=16]="ARGUMENT_WITHOUT_VALUE",e[e.CANNOT_MOVE_BORROWED_VALUE=17]="CANNOT_MOVE_BORROWED_VALUE",e[e.CANNOT_WRITE_TO_EXTENDED_REFERENCE=18]="CANNOT_WRITE_TO_EXTENDED_REFERENCE",e[e.INVALID_REFERENCE_ARGUMENT=19]="INVALID_REFERENCE_ARGUMENT",e[e.INVALID_TX_CONTEXT=20]="INVALID_TX_CONTEXT",e})({}),Sh=(function(e){return e[e.PACKAGE_UPGRADE_ERROR_KIND_UNKNOWN=0]="PACKAGE_UPGRADE_ERROR_KIND_UNKNOWN",e[e.UNABLE_TO_FETCH_PACKAGE=1]="UNABLE_TO_FETCH_PACKAGE",e[e.NOT_A_PACKAGE=2]="NOT_A_PACKAGE",e[e.INCOMPATIBLE_UPGRADE=3]="INCOMPATIBLE_UPGRADE",e[e.DIGEST_DOES_NOT_MATCH=4]="DIGEST_DOES_NOT_MATCH",e[e.UNKNOWN_UPGRADE_POLICY=5]="UNKNOWN_UPGRADE_POLICY",e[e.PACKAGE_ID_DOES_NOT_MATCH=6]="PACKAGE_ID_DOES_NOT_MATCH",e})({}),Ih=(function(e){return e[e.TYPE_ARGUMENT_ERROR_KIND_UNKNOWN=0]="TYPE_ARGUMENT_ERROR_KIND_UNKNOWN",e[e.TYPE_NOT_FOUND=1]="TYPE_NOT_FOUND",e[e.CONSTRAINT_NOT_SATISFIED=2]="CONSTRAINT_NOT_SATISFIED",e})({}),Oh=class extends b{constructor(){super("sui.rpc.v2.ExecutionStatus",[{no:1,name:"success",kind:"scalar",opt:!0,T:8},{no:2,name:"error",kind:"message",T:()=>Ah}])}},Iu=new Oh,Nh=class extends b{constructor(){super("sui.rpc.v2.ExecutionError",[{no:1,name:"description",kind:"scalar",opt:!0,T:9},{no:2,name:"command",kind:"scalar",opt:!0,T:4,L:0},{no:3,name:"kind",kind:"enum",opt:!0,T:()=>["sui.rpc.v2.ExecutionError.ExecutionErrorKind",Eh]},{no:4,name:"abort",kind:"message",oneof:"errorDetails",T:()=>_h},{no:5,name:"size_error",kind:"message",oneof:"errorDetails",T:()=>Mh},{no:6,name:"command_argument_error",kind:"message",oneof:"errorDetails",T:()=>Gh},{no:7,name:"type_argument_error",kind:"message",oneof:"errorDetails",T:()=>qh},{no:8,name:"package_upgrade_error",kind:"message",oneof:"errorDetails",T:()=>Wh},{no:9,name:"index_error",kind:"message",oneof:"errorDetails",T:()=>Ou},{no:10,name:"object_id",kind:"scalar",oneof:"errorDetails",T:9},{no:11,name:"coin_deny_list_error",kind:"message",oneof:"errorDetails",T:()=>Lh},{no:12,name:"congested_objects",kind:"message",oneof:"errorDetails",T:()=>$h}])}},Ah=new Nh,Ch=class extends b{constructor(){super("sui.rpc.v2.MoveAbort",[{no:1,name:"abort_code",kind:"scalar",opt:!0,T:4,L:0},{no:2,name:"location",kind:"message",T:()=>Dh},{no:3,name:"clever_error",kind:"message",T:()=>jh}])}},_h=new Ch,Rh=class extends b{constructor(){super("sui.rpc.v2.MoveLocation",[{no:1,name:"package",kind:"scalar",opt:!0,T:9},{no:2,name:"module",kind:"scalar",opt:!0,T:9},{no:3,name:"function",kind:"scalar",opt:!0,T:13},{no:4,name:"instruction",kind:"scalar",opt:!0,T:13},{no:5,name:"function_name",kind:"scalar",opt:!0,T:9}])}},Dh=new Rh,xh=class extends b{constructor(){super("sui.rpc.v2.CleverError",[{no:1,name:"error_code",kind:"scalar",opt:!0,T:4,L:0},{no:2,name:"line_number",kind:"scalar",opt:!0,T:4,L:0},{no:3,name:"constant_name",kind:"scalar",opt:!0,T:9},{no:4,name:"constant_type",kind:"scalar",opt:!0,T:9},{no:5,name:"rendered",kind:"scalar",oneof:"value",T:9},{no:6,name:"raw",kind:"scalar",oneof:"value",T:12}])}},jh=new xh,Bh=class extends b{constructor(){super("sui.rpc.v2.SizeError",[{no:1,name:"size",kind:"scalar",opt:!0,T:4,L:0},{no:2,name:"max_size",kind:"scalar",opt:!0,T:4,L:0}])}},Mh=new Bh,Ph=class extends b{constructor(){super("sui.rpc.v2.IndexError",[{no:1,name:"index",kind:"scalar",opt:!0,T:13},{no:2,name:"subresult",kind:"scalar",opt:!0,T:13}])}},Ou=new Ph,Uh=class extends b{constructor(){super("sui.rpc.v2.CoinDenyListError",[{no:1,name:"address",kind:"scalar",opt:!0,T:9},{no:2,name:"coin_type",kind:"scalar",opt:!0,T:9}])}},Lh=new Uh,Vh=class extends b{constructor(){super("sui.rpc.v2.CongestedObjects",[{no:1,name:"objects",kind:"scalar",repeat:2,T:9}])}},$h=new Vh,Fh=class extends b{constructor(){super("sui.rpc.v2.CommandArgumentError",[{no:1,name:"argument",kind:"scalar",opt:!0,T:13},{no:2,name:"kind",kind:"enum",opt:!0,T:()=>["sui.rpc.v2.CommandArgumentError.CommandArgumentErrorKind",kh]},{no:3,name:"index_error",kind:"message",T:()=>Ou}])}},Gh=new Fh,zh=class extends b{constructor(){super("sui.rpc.v2.PackageUpgradeError",[{no:1,name:"kind",kind:"enum",opt:!0,T:()=>["sui.rpc.v2.PackageUpgradeError.PackageUpgradeErrorKind",Sh]},{no:2,name:"package_id",kind:"scalar",opt:!0,T:9},{no:3,name:"digest",kind:"scalar",opt:!0,T:9},{no:4,name:"policy",kind:"scalar",opt:!0,T:13},{no:5,name:"ticket_id",kind:"scalar",opt:!0,T:9}])}},Wh=new zh,Jh=class extends b{constructor(){super("sui.rpc.v2.TypeArgumentError",[{no:1,name:"type_argument",kind:"scalar",opt:!0,T:13},{no:2,name:"kind",kind:"enum",opt:!0,T:()=>["sui.rpc.v2.TypeArgumentError.TypeArgumentErrorKind",Ih]}])}},qh=new Jh;var Hh=(function(e){return e[e.UNKNOWN=0]="UNKNOWN",e[e.DOES_NOT_EXIST=1]="DOES_NOT_EXIST",e[e.EXISTS=2]="EXISTS",e})({}),Xh=(function(e){return e[e.UNKNOWN=0]="UNKNOWN",e[e.DOES_NOT_EXIST=1]="DOES_NOT_EXIST",e[e.OBJECT_WRITE=2]="OBJECT_WRITE",e[e.PACKAGE_WRITE=3]="PACKAGE_WRITE",e[e.ACCUMULATOR_WRITE=4]="ACCUMULATOR_WRITE",e})({}),Yh=(function(e){return e[e.ID_OPERATION_UNKNOWN=0]="ID_OPERATION_UNKNOWN",e[e.NONE=1]="NONE",e[e.CREATED=2]="CREATED",e[e.DELETED=3]="DELETED",e})({}),Qh=(function(e){return e[e.ACCUMULATOR_OPERATION_UNKNOWN=0]="ACCUMULATOR_OPERATION_UNKNOWN",e[e.MERGE=1]="MERGE",e[e.SPLIT=2]="SPLIT",e})({}),Zh=(function(e){return e[e.ACCUMULATOR_VALUE_UNKNOWN=0]="ACCUMULATOR_VALUE_UNKNOWN",e[e.INTEGER=1]="INTEGER",e[e.INTEGER_TUPLE=2]="INTEGER_TUPLE",e[e.EVENT_DIGEST=3]="EVENT_DIGEST",e})({}),Kh=(function(e){return e[e.UNCHANGED_CONSENSUS_OBJECT_KIND_UNKNOWN=0]="UNCHANGED_CONSENSUS_OBJECT_KIND_UNKNOWN",e[e.READ_ONLY_ROOT=1]="READ_ONLY_ROOT",e[e.MUTATE_CONSENSUS_STREAM_ENDED=2]="MUTATE_CONSENSUS_STREAM_ENDED",e[e.READ_CONSENSUS_STREAM_ENDED=3]="READ_CONSENSUS_STREAM_ENDED",e[e.CANCELED=4]="CANCELED",e[e.PER_EPOCH_CONFIG=5]="PER_EPOCH_CONFIG",e})({}),ey=class extends b{constructor(){super("sui.rpc.v2.TransactionEffects",[{no:1,name:"bcs",kind:"message",T:()=>Ot},{no:2,name:"digest",kind:"scalar",opt:!0,T:9},{no:3,name:"version",kind:"scalar",opt:!0,T:5},{no:4,name:"status",kind:"message",T:()=>Iu},{no:5,name:"epoch",kind:"scalar",opt:!0,T:4,L:0},{no:6,name:"gas_used",kind:"message",T:()=>Su},{no:7,name:"transaction_digest",kind:"scalar",opt:!0,T:9},{no:8,name:"gas_object",kind:"message",T:()=>Nu},{no:9,name:"events_digest",kind:"scalar",opt:!0,T:9},{no:10,name:"dependencies",kind:"scalar",repeat:2,T:9},{no:11,name:"lamport_version",kind:"scalar",opt:!0,T:4,L:0},{no:12,name:"changed_objects",kind:"message",repeat:2,T:()=>Nu},{no:13,name:"unchanged_consensus_objects",kind:"message",repeat:2,T:()=>ay},{no:14,name:"auxiliary_data_digest",kind:"scalar",opt:!0,T:9},{no:15,name:"unchanged_loaded_runtime_objects",kind:"message",repeat:2,T:()=>Dr}])}},Au=new ey,ty=class extends b{constructor(){super("sui.rpc.v2.ChangedObject",[{no:1,name:"object_id",kind:"scalar",opt:!0,T:9},{no:2,name:"input_state",kind:"enum",opt:!0,T:()=>["sui.rpc.v2.ChangedObject.InputObjectState",Hh,"INPUT_OBJECT_STATE_"]},{no:3,name:"input_version",kind:"scalar",opt:!0,T:4,L:0},{no:4,name:"input_digest",kind:"scalar",opt:!0,T:9},{no:5,name:"input_owner",kind:"message",T:()=>En},{no:6,name:"output_state",kind:"enum",opt:!0,T:()=>["sui.rpc.v2.ChangedObject.OutputObjectState",Xh,"OUTPUT_OBJECT_STATE_"]},{no:7,name:"output_version",kind:"scalar",opt:!0,T:4,L:0},{no:8,name:"output_digest",kind:"scalar",opt:!0,T:9},{no:9,name:"output_owner",kind:"message",T:()=>En},{no:12,name:"accumulator_write",kind:"message",T:()=>iy},{no:10,name:"id_operation",kind:"enum",opt:!0,T:()=>["sui.rpc.v2.ChangedObject.IdOperation",Yh]},{no:11,name:"object_type",kind:"scalar",opt:!0,T:9}])}},Nu=new ty,ny=class extends b{constructor(){super("sui.rpc.v2.EventDigestEntry",[{no:1,name:"event_index",kind:"scalar",opt:!0,T:4,L:0},{no:2,name:"digest",kind:"scalar",opt:!0,T:9}])}},ry=new ny,sy=class extends b{constructor(){super("sui.rpc.v2.AccumulatorWrite",[{no:1,name:"address",kind:"scalar",opt:!0,T:9},{no:2,name:"accumulator_type",kind:"scalar",opt:!0,T:9},{no:3,name:"operation",kind:"enum",opt:!0,T:()=>["sui.rpc.v2.AccumulatorWrite.AccumulatorOperation",Qh]},{no:4,name:"value_kind",kind:"enum",opt:!0,T:()=>["sui.rpc.v2.AccumulatorWrite.AccumulatorValue",Zh]},{no:5,name:"integer_value",kind:"scalar",opt:!0,T:4,L:0},{no:6,name:"integer_tuple",kind:"scalar",repeat:1,T:4,L:0},{no:7,name:"event_digest_value",kind:"message",repeat:2,T:()=>ry}])}},iy=new sy,oy=class extends b{constructor(){super("sui.rpc.v2.UnchangedConsensusObject",[{no:1,name:"kind",kind:"enum",opt:!0,T:()=>["sui.rpc.v2.UnchangedConsensusObject.UnchangedConsensusObjectKind",Kh]},{no:2,name:"object_id",kind:"scalar",opt:!0,T:9},{no:3,name:"version",kind:"scalar",opt:!0,T:4,L:0},{no:4,name:"digest",kind:"scalar",opt:!0,T:9},{no:5,name:"object_type",kind:"scalar",opt:!0,T:9}])}},ay=new oy;function at(e){return{afterCheckpoint:e.start!=null&&e.start>0n?Number(e.start-1n):void 0,beforeCheckpoint:e.end!=null?Number(e.end):void 0}}function An(e,t){return{sentAddress:e?.sender,affectedAddress:e?.affectedAddress,affectedObject:e?.affectedObject,function:e?.function,...at(t)}}function Cn(e,t){return{sender:e?.sender,module:e?.emitModule,type:e?.eventType,...at(t)}}var cy={INTERNAL_SERVER_ERROR:"ServerError",REQUEST_TIMEOUT:"ServerError",RESOURCE_EXHAUSTED:"RateLimited"};function xi(e){let t=e.errors??[],n=t.map(r=>r.message).join(`
`);if(t.length>0){let r=t.map(({extensions:s})=>cy[String(s?.code)]);throw new ie(n,{reason:r.every(s=>s!==void 0)?r[0]:void 0,cause:t})}if(!e.data)throw new j("Protocol","GraphQL response has no data");return e.data}async function ct(e,t){return xi(await e.query(t))}function ji(){return new ie("No checkpoint has been indexed yet",{reason:"Unavailable"})}async function Bi(e,t){let n=await ct(e,{query:ou,signal:t});if(!n.checkpoint)throw ji();return{chain:n.chainIdentifier,tip:BigInt(n.checkpoint.sequenceNumber)}}var _n=e=>new TextEncoder().encode(e),Rn=e=>new TextDecoder().decode(e);function Cu(e,t,n){return pr(t,{cursor:_n(e.cursor),itemId:n})}function _u(e,t){let n=t.options.pollInterval??li;switch(t.family){case"checkpoints":return t.options.include?.transactions?fy(e,t.options.include.transactions,n):uy(e);case"transactions":return dy(e,t);case"events":return py(e,t)}}function uy({client:e,subscribe:t}){return{name:"checkpoints",resolveFilter:async()=>{},page:async({range:n,signal:r,...s})=>Ur("checkpoints",await ct(e,{query:au,variables:{filter:at(n),...s},signal:r}),i=>i.checkpoints),subscribe:(n,{after:r,start:s},i)=>Lr(t({query:cu,variables:{after:r,...at({start:s})},signal:n},i),o=>o.checkpoints),position:(n,r)=>pr(r),checkpoint:n=>BigInt(n.sequenceNumber),map:({node:n})=>({$kind:"Checkpoint",checkpoint:Vr(n,"Checkpoint stream")})}}var ly=20;function fy({client:e,subscribe:t},n,r){let s=Dt(n);async function i(o,a){let c=o.transactions;if(!c)throw new j("Protocol",`Checkpoint ${o.sequenceNumber} has no transactions`);let l=[...c.nodes],{hasNextPage:f,endCursor:d}=c.pageInfo;for(;f;){let h=await ct(e,{query:hu,variables:{atCheckpoint:o.sequenceNumber,after:d,...s},signal:a});if((h.checkpoint?.sequenceNumber??-1)<o.sequenceNumber){await vt(r,a);continue}let v=h.transactions;if(!v)throw new j("Protocol","GraphQL transactions page is missing");if(l.push(...v.nodes),f=v.pageInfo.hasNextPage&&v.nodes.length>0,f&&(!v.pageInfo.endCursor||v.pageInfo.endCursor===d))throw new j("Protocol","GraphQL transactions pagination did not advance");d=v.pageInfo.endCursor}let p=[];for(let h of l)p.push(await Mi(e,h,a));return{...o,transactions:{...c,nodes:p}}}return{name:"checkpoints",pageSize:ly,resolveFilter:async()=>{},page:async({range:o,signal:a,...c})=>{let l=Ur("checkpoints",await ct(e,{query:pu,variables:{filter:at(o),...c,...s},signal:a}),d=>d.checkpoints),f=await Promise.all(l.edges.map(async d=>({...d,node:await i(d.node,a)})));return{...l,edges:f}},subscribe:(o,{after:a,start:c},l)=>Ru(Lr(t({query:mu,variables:{after:a,...at({start:c}),...s},signal:o},l),f=>f.checkpoints),f=>i(f,o)),position:(o,a)=>pr(a),checkpoint:o=>BigInt(o.sequenceNumber),map:({node:o})=>({$kind:"Checkpoint",checkpoint:{...Vr(o,"Checkpoint stream"),transactions:o.transactions.nodes.map(a=>Du(a,n))}})}}async function*Ru(e,t){for await(let n of e)yield n.node?{...n,node:await t(n.node)}:n}function Mi(e,t,n){let r=async(s,i)=>{let o=await s;if(!o.transaction)throw new ie(`Transaction ${i} is not indexed yet`,{reason:"Unavailable"});return o};return Ui(t,{events:s=>r(ct(e,{query:Pr,variables:s,signal:n}),s.digest),objectChanges:s=>r(ct(e,{query:Mr,variables:s,signal:n}),s.digest)})}function Du(e,t){if(!e.effects?.status)throw new j("Protocol",`Transaction ${e.digest} has no effects`);return en(e,t)}function dy({client:e,subscribe:t,mvr:n},{options:r}){let s=Dt(r.include),i;return{name:"transactions",async resolveFilter(o){return i=r.filter&&await lr(n,r.filter,o),i},page:async({range:o,signal:a,...c})=>{let l=Ur("transactions",await ct(e,{query:fu,variables:{filter:An(i,o),...c,...s},signal:a}),d=>d.transactions),f=[];for(let d of l.edges)f.push({...d,node:await Mi(e,d.node,a)});return{...l,edges:f}},subscribe:(o,{after:a,start:c},l)=>Ru(Lr(t({query:du,variables:{filter:An(i,{start:c}),after:a,...s},signal:o},l),f=>f.transactions),f=>Mi(e,f,o)),position:(o,a)=>Cu(o,a,o.node.digest),checkpoint:o=>ju(o.effects?.checkpoint),map:({node:o})=>({$kind:"Transaction",transaction:Du(o,r.include)})}}function py({client:e,subscribe:t,mvr:n},{options:r}){let s;return{name:"events",async resolveFilter(i){return s=r.filter&&await fr(n,r.filter,i),s},page:async({range:i,signal:o,...a})=>Ur("events",await ct(e,{query:uu,variables:{filter:Cn(s,i),...a},signal:o}),c=>c.events),subscribe:(i,{after:o,start:a},c)=>Lr(t({query:lu,variables:{filter:Cn(s,{start:a}),after:o},signal:i},c),l=>l.events),position:(i,o)=>Cu(i,o,`${my(i.node)}:${i.node.sequenceNumber}`),checkpoint:i=>ju(i.transaction?.effects?.checkpoint),map:({node:i,checkpoint:o})=>({$kind:"Event",event:Pi(i,o.toString(),"Event stream")})}}function xu(e,t){let n=e.checkpoint(t.node);if(n===null)throw new j("Protocol",`${e.name} page item has no checkpoint`);return{position:e.position(t,n),item:{node:t.node,checkpoint:n}}}function ju(e){return e?BigInt(e.sequenceNumber):null}function my(e){let t=e.transaction?.digest;if(!t)throw new j("Protocol","Event has no transaction digest");return t}function Ur(e,t,n){let r=n(t);if(!r)throw new j("Protocol",`GraphQL ${e} connection is missing`);if(t.checkpoint===void 0)throw new j("Protocol",`GraphQL ${e} page has no checkpoint`);if(!t.checkpoint)throw ji();return{...r,viewedAt:BigInt(t.checkpoint.sequenceNumber)}}async function*Lr(e,t){for await(let n of e){let r=t(xi(n));if(!r)throw new j("Protocol","GraphQL subscription response has no edge");yield{cursor:r.cursor,node:r.node??null}}}function Bu(e,t,n,r){return{[Symbol.asyncIterator]:()=>hy(e,Pu(t),n,r)}}function Mu(e){let{after:t,start:n}=Pu(e);return t!==void 0||n!==void 0&&n>0n}function Pu(e){if(!e)return{};if("checkpoint"in e)return{start:e.checkpoint};let{kind:t,cursor:n,checkpoint:r}=e.position;return n?{after:Rn(n)}:{start:t==="Item"?r+1n:r}}async function*hy(e,t,n,r){let s=e.subscribe(n,t,r)[Symbol.asyncIterator]();try{for(let i=await s.next();!i.done;i=await s.next()){let{node:o,cursor:a}=i.value;if(o===null){yield{$kind:"Progress",position:mr(_n(a))};continue}let c=e.checkpoint(o);if(c===null)throw new j("Protocol",`Live ${e.name} item has no checkpoint`);yield{$kind:"Item",position:e.position({cursor:a,node:o},c),item:{node:o,checkpoint:c}}}}finally{await s.return?.()}}var yy=50;async function*Uu(e,t){let{order:n,range:r,signal:s}=t,i=e.pageSize??yy,o=n==="descending",a=await e.page({range:r,...o?{last:i}:{first:i},after:t.after&&Rn(t.after),before:t.before&&Rn(t.before),signal:s});if(o&&r.end!==void 0&&a.viewedAt<r.end-1n)return{next:{more:!1},notIndexed:!0};let c=o?[...a.edges].reverse():a.edges;for(let p of c)yield xu(e,p);let{pageInfo:l}=a,f=o?l.hasPreviousPage:l.hasNextPage,d=o?l.startCursor:l.endCursor;return{next:{more:f,cursor:d===null?void 0:_n(d)},covered:o?void 0:a.viewedAt}}function Lu(e,t){return gy(e.client,_u(e,t))}function gy(e,t){return{transport:"graphql",family:t.name,live:"resume",canResume:Mu,async initialize(n){let r=await t.resolveFilter(n),s=await Bi(e,n);return{chain:s.chain,filter:r,indexedTip:s.tip}},async indexedTip(n){return(await Bi(e,n)).tip},fetchPage:n=>Uu(t,n),subscribe:(n,r,s)=>Bu(t,n,r,s),mapItem:n=>t.map(n),retryReason:n=>n instanceof ie?n.reason:void 0}}var by=40,Gu=class extends Ma{#n;#t;constructor({graphqlClient:e,mvr:t,restrictedMoveCalls:n,subscribe:r}){super({network:e.network,base:e,mvr:t,restrictedMoveCalls:n}),this.#n=e,this.#t=r}createLedgerStreamAdapter(e){return Lu({client:this.#n,subscribe:this.#t,mvr:this.mvr},e)}async#r(e,t,n){let{data:r,errors:s}=await this.#n.query(e);tn(s);let i=r&&(t?t(r):r);if(i==null)throw n?.()??new Error("Missing response data");return i}#s(e,t){return Ui(e,{events:n=>this.#r({query:Pr,variables:n,signal:t}),objectChanges:n=>this.#r({query:Mr,variables:n,signal:t})})}async getObjects(e){let t=dt(e.objectIds,by),n=[];for(let r of t){let s=await this.#r({query:iu,signal:e.signal,variables:{objectKeys:r.map(i=>({address:i})),includeContent:e.include?.content??!1,includePreviousTransaction:e.include?.previousTransaction??!1,includeObjectBcs:e.include?.objectBcs??!1,includeJson:e.include?.json??!1,includeDisplay:e.include?.display??!1}},i=>i.multiGetObjects);n.push(...r.map(i=>({objectId:i,normalized:S(i)})).map(({objectId:i,normalized:o})=>s.find(a=>a?.address===o)??new cn("notFound",`Object ${o} not found`,{reason:"notFound",objectId:i})).map(i=>{if(i instanceof cn)return i;let o=i.asMoveObject?.contents?.bcs?B(i.asMoveObject.contents.bcs):void 0,a=i.objectBcs?B(i.objectBcs):void 0,c;i.asMovePackage?c="package":i.asMoveObject?.contents?.type?.repr?c=i.asMoveObject.contents.type.repr:c="";let l=e.include?.json?i.asMoveObject?.contents?.json?i.asMoveObject.contents.json:null:void 0,f=Vu(e.include?.display,i.asMoveObject?.contents?.display);return{objectId:i.address,version:i.version?.toString(),digest:i.digest,owner:Li(i.owner),type:c,content:o,previousTransaction:i.previousTransaction?.digest??void 0,objectBcs:a,json:l,display:f}}))}return{objects:n}}async listOwnedObjects(e){let t=await this.#r({query:su,signal:e.signal,variables:{owner:e.owner,limit:e.limit,cursor:e.cursor,filter:e.type?{type:(await this.mvr.resolveType({type:e.type,signal:e.signal})).type}:void 0,includeContent:e.include?.content??!1,includePreviousTransaction:e.include?.previousTransaction??!1,includeObjectBcs:e.include?.objectBcs??!1,includeJson:e.include?.json??!1,includeDisplay:e.include?.display??!1}},n=>n.address?.objects);return{objects:t.nodes.map(n=>({objectId:n.address,version:n.version?.toString(),digest:n.digest,owner:Li(n.owner),type:n.contents?.type?.repr,content:n.contents?.bcs?B(n.contents.bcs):void 0,previousTransaction:n.previousTransaction?.digest??void 0,objectBcs:n.objectBcs?B(n.objectBcs):void 0,json:e.include?.json?n.contents?.json?n.contents.json:null:void 0,display:Vu(e.include?.display,n.contents?.display)})),hasNextPage:t.pageInfo.hasNextPage,cursor:t.pageInfo.endCursor??null}}async listCoins(e){let t=e.coinType??Vt,n=await this.#r({query:Xc,signal:e.signal,variables:{owner:e.owner,cursor:e.cursor,first:e.limit,type:`0x2::coin::Coin<${(await this.mvr.resolveType({type:t,signal:e.signal})).type}>`}},r=>r.address?.objects);return{cursor:n.pageInfo.endCursor??null,hasNextPage:n.pageInfo.hasNextPage,objects:n.nodes.map(r=>({objectId:r.address,version:r.version?.toString(),digest:r.digest,owner:Li(r.owner),type:r.contents?.type?.repr,balance:r.contents?.json?.balance}))}}async getBalance(e){let t=e.coinType??Vt,n=await this.#r({query:Jc,signal:e.signal,variables:{owner:e.owner,coinType:(await this.mvr.resolveType({type:t,signal:e.signal})).type}},i=>i.address?.balance),r=BigInt(n.addressBalance??"0"),s=BigInt(n.totalBalance??"0")-r;return{balance:{coinType:n.coinType?.repr??t,balance:n.totalBalance??"0",coinBalance:s.toString(),addressBalance:r.toString()}}}async getCoinMetadata(e){let t=(await this.mvr.resolveType({type:e.coinType,signal:e.signal})).type,{data:n,errors:r}=await this.#n.query({query:Hc,signal:e.signal,variables:{coinType:t}});return tn(r),n?.coinMetadata?{coinMetadata:{id:n.coinMetadata.address,decimals:n.coinMetadata.decimals,name:n.coinMetadata.name,symbol:n.coinMetadata.symbol,description:n.coinMetadata.description,iconUrl:n.coinMetadata.iconUrl??null}}:{coinMetadata:null}}async listBalances(e){let t=await this.#r({query:Wc,signal:e.signal,variables:{owner:e.owner,limit:e.limit,cursor:e.cursor}},n=>n.address?.balances);return{cursor:t.pageInfo.endCursor??null,hasNextPage:t.pageInfo.hasNextPage,balances:t.nodes.map(n=>{let r=BigInt(n.addressBalance??"0"),s=BigInt(n.totalBalance??"0")-r;return{coinType:n.coinType?.repr,balance:n.totalBalance,coinBalance:s.toString(),addressBalance:r.toString()}})}}async getTransaction(e){let t=await this.#r({query:bu,signal:e.signal,variables:{digest:e.digest,...Dt(e.include)}},n=>n.transaction,()=>new so("notFound",e.digest));return en(await this.#s(t,e.signal),e.include)}async executeTransaction(e){return en((await this.#r({query:gu,signal:e.signal,variables:{transactionDataBcs:F(e.transaction),signatures:e.signatures,...Dt(e.include)}},t=>t.executeTransaction)).effects?.transaction,e.include)}async simulateTransaction(e){e.transaction instanceof Uint8Array||await e.transaction.prepareForSerialization({client:this});let t=e.doGasSelection??(e.transaction instanceof Uint8Array?Go(e.transaction):e.transaction.getData().gasData.payment?.length===0),n=await this.#r({query:yu,signal:e.signal,variables:{transaction:e.transaction instanceof Uint8Array?{bcs:{value:F(e.transaction)}}:Bc(e.transaction),...Dt(e.include),includeCommandResults:e.include?.commandResults??!1,doGasSelection:t,checksEnabled:e.checksEnabled??!0}},o=>o.simulateTransaction),r=en(n.effects?.transaction,e.include),s=zo(n.effects?.transaction?.effects?.gasEffects?.gasObject?.address),i=e.include?.commandResults&&n.outputs?n.outputs.map(o=>({returnValues:(o.returnValues??[]).map(a=>({bcs:a.value?.bcs?B(a.value.bcs):null})),mutatedReferences:(o.mutatedReferences??[]).map(a=>({bcs:a.value?.bcs?B(a.value.bcs):null}))})):void 0;return r.$kind==="Transaction"?{$kind:"Transaction",Transaction:r.Transaction,commandResults:i,gasPaymentMocked:s}:{$kind:"FailedTransaction",FailedTransaction:r.FailedTransaction,commandResults:i,gasPaymentMocked:s}}async getReferenceGasPrice(e){return{referenceGasPrice:await this.#r({query:eu,signal:e?.signal},t=>t.epoch?.referenceGasPrice)??""}}async getProtocolConfig(e){let t=await this.#r({query:Kc,signal:e?.signal},s=>s.epoch?.protocolConfigs),n={};for(let s of t?.featureFlags??[])n[s.key]=s.value;let r={};for(let s of t?.configs??[])r[s.key]=s.value??null;return{protocolConfig:{protocolVersion:t?.protocolVersion?.toString()??null,featureFlags:n,attributes:r}}}async getCurrentSystemState(e){let t=await this.#r({query:Yc,signal:e?.signal},s=>s.epoch);if(!t)throw new Error("Epoch data not found in response");let n=t.startTimestamp?new Date(t.startTimestamp).getTime().toString():null,r=t.systemState?.json;return{systemState:{systemStateVersion:r?.system_state_version?.toString()??null,epoch:t.epochId?.toString()??null,protocolVersion:t.protocolConfigs?.protocolVersion?.toString()??null,referenceGasPrice:t.referenceGasPrice??null,epochStartTimestampMs:n,safeMode:r?.safe_mode??!1,safeModeStorageRewards:r?.safe_mode_storage_rewards??null,safeModeComputationRewards:r?.safe_mode_computation_rewards??null,safeModeStorageRebates:r?.safe_mode_storage_rebates?.toString()??null,safeModeNonRefundableStorageFee:r?.safe_mode_non_refundable_storage_fee?.toString()??null,parameters:{epochDurationMs:r?.parameters?.epoch_duration_ms?.toString()??null,stakeSubsidyStartEpoch:r?.parameters?.stake_subsidy_start_epoch?.toString()??null,maxValidatorCount:r?.parameters?.max_validator_count?.toString()??null,minValidatorJoiningStake:r?.parameters?.min_validator_joining_stake?.toString()??null,validatorLowStakeThreshold:r?.parameters?.validator_low_stake_threshold?.toString()??null,validatorLowStakeGracePeriod:r?.parameters?.validator_low_stake_grace_period?.toString()??null},storageFund:{totalObjectStorageRebates:r?.storage_fund?.total_object_storage_rebates??null,nonRefundableBalance:r?.storage_fund?.non_refundable_balance??null},stakeSubsidy:{balance:r?.stake_subsidy?.balance??null,distributionCounter:r?.stake_subsidy?.distribution_counter?.toString()??null,currentDistributionAmount:r?.stake_subsidy?.current_distribution_amount?.toString()??null,stakeSubsidyPeriodLength:r?.stake_subsidy?.stake_subsidy_period_length?.toString()??null,stakeSubsidyDecreaseRate:r?.stake_subsidy?.stake_subsidy_decrease_rate??null}}}}async listDynamicFields(e){let t=e.include?.value??!1,n=await this.#r({query:Qc,signal:e.signal,variables:{parentId:e.parentId,first:e.limit,cursor:e.cursor,includeValue:t}},r=>r.address?.dynamicFields);return{dynamicFields:n.nodes.map(r=>{let s=r.name?.type?.repr,i=r.value?.__typename==="MoveObject",o=r.value?.__typename==="MoveObject"?r.value.contents?.type?.repr:r.value?.type?.repr,a=i?`0x2::dynamic_field::Field<0x2::dynamic_object_field::Wrapper<${s}>,0x2::object::ID>`:`0x2::dynamic_field::Field<${s},${o}>`,c;if(t){let l=r.value?.__typename==="MoveObject"?r.value.contents?.bcs:r.value?.__typename==="MoveValue"?r.value.bcs:null;if(l==null)throw new Error(`Missing value for dynamic field ${r.address}`);c={type:o,bcs:B(l)}}return{$kind:i?"DynamicObject":"DynamicField",fieldId:r.address,type:H(a),name:{type:s,bcs:B(r.name?.bcs)},valueType:o,childId:r.value?.__typename==="MoveObject"?r.value.address:void 0,value:c}}),cursor:n.pageInfo.endCursor??null,hasNextPage:n.pageInfo.hasNextPage}}async listTransactions(e){let{descending:t,after:n,before:r,limit:s}=cr(e),i=ur(e),o=An(e.filter?await lr(this.mvr,e.filter,e.signal):void 0,i),a=await this.#r({query:Tu,signal:e.signal,variables:{filter:o,first:t?void 0:s,after:n,last:t?s:void 0,before:r,...Dt(e.include)}},f=>f.transactions),c=a.edges.map(f=>f.node);t&&c.reverse();let l=[];for(let f of c)l.push(en(await this.#s(f,e.signal),e.include));return{transactions:l,...Vi(a,t)}}async listEvents(e){let{descending:t,after:n,before:r,limit:s}=cr(e),i=ur(e),o=Cn(e.filter?await fr(this.mvr,e.filter,e.signal):void 0,i),a=await this.#r({query:tu,signal:e.signal,variables:{filter:o,first:t?void 0:s,after:n,last:t?s:void 0,before:r}},l=>l.events),c=a.edges.map(l=>l.node);return t&&c.reverse(),{events:c.map(l=>{let f=l.transaction?.effects?.checkpoint?.sequenceNumber;return Pi(l,f==null?null:String(f),"listEvents")}),...Vi(a,t)}}async listCheckpoints(e){let{descending:t,after:n,before:r,limit:s}=cr(e),i=at(ur(e)),o=await this.#r({query:zc,signal:e.signal,variables:{filter:i,first:t?void 0:s,after:n,last:t?s:void 0,before:r}},c=>c.checkpoints),a=o.edges.map(c=>c.node);return t&&a.reverse(),{checkpoints:a.map(c=>Vr(c,"listCheckpoints")),...Vi(o,t)}}async verifySignature(e){let{intentScope:t,message:n,address:r,checkAddressAliases:s}=qo(e),i=Jo(e.signature);if(!i)return{valid:!1,reason:"Cannot parse signature"};let{data:o,errors:a}=await this.#n.query({query:wu,signal:e.signal,variables:{message:F(n),signature:F(i),intentScope:t==="TransactionData"?Di.TransactionData:Di.PersonalMessage,author:r,checkAddressAliases:s}}),c=a?.find(f=>f.path?.[0]==="verifySignature"&&f.extensions?.code==="BAD_USER_INPUT");if(c)return{valid:!1,reason:c.message};tn(a);let l=o?.verifySignature?.success;if(typeof l!="boolean")throw new Error("The node returned no signature verification verdict");return l?{valid:!0}:{valid:!1,reason:"Signature is not valid"}}async defaultNameServiceName(e){let{data:t,errors:n}=await this.#n.query({query:nu,signal:e.signal,variables:{address:e.address}});return tn(n),{data:{name:t?.address?.defaultNameRecord?.domain??null}}}async resolveNameServiceAddress(e){let{data:t,errors:n}=await this.#n.query({query:ru,signal:e.signal,variables:{name:e.name}});return tn(n),{address:t?.address?.address??null}}async getMoveFunction(e){let t=await this.#r({query:Zc,signal:e.signal,variables:{package:(await this.mvr.resolvePackage({package:e.packageId,signal:e.signal})).package,module:e.moduleName,function:e.name}},r=>r.package?.module?.function),n="unknown";switch(t.visibility){case"PUBLIC":n="public";break;case"PRIVATE":n="private";break;case"FRIEND":n="friend";break}return{function:{packageId:S(e.packageId),moduleName:e.moduleName,name:t.name,visibility:n,isEntry:t.isEntry??!1,typeParameters:t.typeParameters?.map(({constraints:r})=>({isPhantom:!1,constraints:r.map(s=>{switch(s){case"COPY":return"copy";case"DROP":return"drop";case"STORE":return"store";case"KEY":return"key";default:return"unknown"}})??[]}))??[],parameters:t.parameters?.map(r=>Fu(r.signature))??[],returns:t.return?.map(({signature:r})=>Fu(r))??[]}}}async getChainIdentifier(e){let t=this.cache.read(["chainIdentifier"],async()=>{let n=await this.#r({query:qc},r=>r.checkpoint);if(!n?.digest)throw new Error("Genesis checkpoint digest not found");return{chainIdentifier:n.digest}});return yn(Promise.resolve(t),e?.signal)}resolveTransactionPlugin(){let e=this.#n;return async function(n,r,s){let i=n.snapshot();i.sender||(i.sender="0x0000000000000000000000000000000000000000000000000000000000000000");let o=Ci(i),a=Xt.toJson(o),c=!r.onlyTransactionKind&&(i.gasData.budget==null||i.gasData.payment==null),{data:l,errors:f}=await e.query({query:vu,variables:{transaction:a,doGasSelection:c,checksEnabled:!r.onlyTransactionKind}});tn(f);let d=l?.simulateTransaction?.effects?.transaction?.effects;if(!r.onlyTransactionKind&&d?.status===Ri.Failure){let v=Ju(d.executionError);throw new Ln(`Transaction resolution failed: ${v?.message??"Transaction failed"}`,{executionError:v})}let p=l?.simulateTransaction?.effects?.transaction?.transactionBcs;if(!p)throw new Error("simulateTransaction did not return resolved transaction data");let h=qe.fromBytes(B(p)).snapshot();return r.onlyTransactionKind?n.applyResolvedData({...h,sender:null,gasData:{budget:null,owner:null,payment:null,price:null},expiration:null}):n.applyResolvedData(h),await Eu({transactionData:n,client:e,epoch:d?.epoch?.epochId,originalTransactionData:i,isTransactionKindOnly:!!r.onlyTransactionKind,doGasSelection:c}),await s()}}};function Vu(e,t){if(e)return t?{output:t.output??null,errors:t.errors??null}:null}function tn(e){if(!e||e.length===0)return;let t=e.map(n=>new Ty(n));throw t.length===1?t[0]:new AggregateError(t)}var Ty=class extends Error{constructor(e){super(e.message),this.locations=e.locations}};function Li(e){switch(e.__typename){case"AddressOwner":return{$kind:"AddressOwner",AddressOwner:e.address?.address};case"ConsensusAddressOwner":return{$kind:"ConsensusAddressOwner",ConsensusAddressOwner:{owner:e?.address?.address,startVersion:String(e.startVersion)}};case"ObjectOwner":return{$kind:"ObjectOwner",ObjectOwner:e.address?.address};case"Immutable":return{$kind:"Immutable",Immutable:!0};case"Shared":return{$kind:"Shared",Shared:{initialSharedVersion:String(e.initialSharedVersion)}}}}function Vr(e,t){let n=e.timestamp?Date.parse(e.timestamp):NaN,r=e.epoch?.epochId;if(!e.digest||Number.isNaN(n)||r==null)throw new Error(`${t} response is missing expected checkpoint fields`);return{sequenceNumber:String(e.sequenceNumber),digest:e.digest,epoch:String(r),timestampMs:n}}function zu(e,t){let n=e.transactionModule?.package?.address,r=e.transactionModule?.name,s=e.contents?.type?.repr;if(!n||!r||!s)throw new Error(`${t} response is missing expected event fields`);return{packageId:S(n),module:r,sender:S(e.sender?.address??"0x0"),eventType:H(s),bcs:e.contents?.bcs?B(e.contents.bcs):new Uint8Array,json:e.contents?.json??null}}function Pi(e,t,n){let r=e.transaction?.digest;if(!r||t==null)throw new Error(`${n} response is missing expected event fields`);return{...zu(e,n),checkpoint:t,transactionDigest:r,eventIndex:e.sequenceNumber}}function Dt(e={}){return{includeTransaction:e.transaction??!1,includeEffects:e.effects??!1,includeEvents:e.events??!1,includeBalanceChanges:e.balanceChanges??!1,includeObjectTypes:e.objectTypes??!1,includeBcs:e.bcs??!1}}var vy=50;async function Ui(e,t){let n=e.effects,r=a=>a?.nodes.length===vy;if(!r(n?.events)&&!r(n?.objectChanges))return e;let{digest:s}=e,[i,o]=await Promise.all([r(n.events)?$u(s,async a=>(await t.events({digest:s,after:a})).transaction?.effects?.events):n.events,r(n.objectChanges)?$u(s,async a=>(await t.objectChanges({digest:s,after:a})).transaction?.effects?.objectChanges):n.objectChanges]);return{...e,effects:{...n,events:i,objectChanges:o}}}async function $u(e,t){let n=[],r=null;for(;;){let s=await t(r);if(!s)throw new Error(`Missing a page of transaction ${e}`);if(n.push(...s.nodes),!s.pageInfo.hasNextPage||s.nodes.length===0)return{nodes:n};r=s.pageInfo.endCursor??null}}function en(e,t){let n={};if(t?.objectTypes){let l=e.effects?.effectsJson;l&&Au.fromJson(l,{ignoreUnknownFields:!0}).changedObjects?.forEach(d=>{d.objectId&&d.objectType&&(n[d.objectId]=d.objectType)});let f=e.effects?.objectChanges?.nodes;if(f)for(let d of f){let p=d.outputState?.asMoveObject?.contents?.type?.repr;d.address&&p&&(n[d.address]=p)}}let r;if(t?.balanceChanges){let l=e.effects?.balanceChangesJson;Array.isArray(l)?r=l.map(f=>{let d=ku.fromJson(f,{ignoreUnknownFields:!0});return{coinType:d.coinType,address:d.address,amount:d.amount}}):r=[]}let s=e.effects?.status===Ri.Success?{success:!0,error:null}:{success:!1,error:Ju(e.effects?.executionError)},i;if(t?.transaction){if(!e.transactionJson)throw new Error("Transaction data is required but missing from GraphQL response");i=$c(Xt.fromJson(Wu(Xt,e.transactionJson),{ignoreUnknownFields:!0}))}let o=t?.bcs&&e.transactionBcs?B(e.transactionBcs):void 0,a=e.effects?.timestamp?Date.parse(e.effects.timestamp):null,c={digest:e.digest,sender:S(e.sender?.address??"0x0"),status:s,effects:t?.effects?Wo(B(e.effects?.effectsBcs)):void 0,epoch:e.effects?.epoch?.epochId?.toString()??null,timestampMs:a!==null&&!Number.isNaN(a)?a:null,checkpoint:e.effects?.checkpoint?.sequenceNumber?.toString()??null,objectTypes:t?.objectTypes?n:void 0,transaction:i,bcs:o,signatures:e.signatures.map(l=>l.signatureBytes),balanceChanges:r,events:t?.events?e.effects?.events?.nodes.map(l=>zu(l,"Transaction"))??[]:void 0};return s.success?{$kind:"Transaction",Transaction:c,FailedTransaction:void 0}:{$kind:"FailedTransaction",Transaction:void 0,FailedTransaction:c}}function Wu(e,t){if(!St(t)||e.typeName.startsWith("google.protobuf."))return t;let n={...t};for(let r of e.fields){let s=r.jsonName in t?r.jsonName:r.localName,i=t[s];if(i==null)continue;let o=a=>r.kind==="message"?Wu(r.T(),a):r.kind==="enum"&&typeof a=="string"&&!wy(r.T(),a)?-1:a;n[s]=Array.isArray(i)?i.map(o):o(i)}return n}function wy([,e,t],n){return typeof e[t&&n.startsWith(t)?n.slice(t.length):n]=="number"}function Fu(e){let t=null;return e.ref==="&"?t="immutable":e.ref==="&mut"&&(t="mutable"),{reference:t,body:$i(e.body)}}function Ju(e){let t=Ey(e),n=e?.message?.match(/in (\d+)\w* command/),r=n?parseInt(n[1],10)-1:void 0;if(t==="MoveAbort"&&e?.abortCode!=null){let s=ky(e),i=Sy(e);return{$kind:"MoveAbort",message:Ms({command:r,location:s?{package:s.package,module:s.module,functionName:s.functionName,instruction:s.instruction}:void 0,abortCode:e.abortCode,cleverError:i?{lineNumber:i.lineNumber,constantName:i.constantName,value:i.value}:void 0}),command:r,MoveAbort:{abortCode:e.abortCode,location:s,cleverError:i}}}return{$kind:"Unknown",message:e?.message??"Transaction failed",command:r,Unknown:null}}function Ey(e){return e?.abortCode!=null?"MoveAbort":e?.message?.match(/^(\w+)/)?.[1]??"Unknown"}function ky(e){if(e.module?.package?.address&&e.module?.name)return{package:e.module?.package?.address,module:e.module?.name,functionName:e.function?.name,instruction:e.instructionOffset??void 0}}function Sy(e){if(e.sourceLineNumber==null)return;let t=BigInt(e.abortCode);return{errorCode:t<=255n?Number(t):void 0,constantName:e.identifier??void 0,value:e.constant??void 0,lineNumber:e.sourceLineNumber??void 0}}function $i(e){switch(e){case"address":return{$kind:"address"};case"bool":return{$kind:"bool"};case"u8":return{$kind:"u8"};case"u16":return{$kind:"u16"};case"u32":return{$kind:"u32"};case"u64":return{$kind:"u64"};case"u128":return{$kind:"u128"};case"u256":return{$kind:"u256"}}if(typeof e=="string")throw new Error(`Unknown type: ${e}`);if("vector"in e)return{$kind:"vector",vector:$i(e.vector)};if("datatype"in e)return{$kind:"datatype",datatype:{typeName:`${S(e.datatype.package)}::${e.datatype.module}::${e.datatype.type}`,typeParameters:e.datatype.typeParameters.map(t=>$i(t))}};if("typeParameter"in e)return{$kind:"typeParameter",index:e.typeParameter};throw new Error(`Unknown type: ${JSON.stringify(e)}`)}function Vi(e,t){let{pageInfo:n}=e,r=t?[...e.edges].reverse():e.edges,s=(t?n.startCursor:n.endCursor)??null,i=s!==null&&(t?n.hasPreviousPage:n.hasNextPage);return{hasNextPage:i,startCursor:r[0]?.cursor??null,endCursor:i?s:r.at(-1)?.cursor??null}}var qu=/[\r\n]/g,Hu=class{#n;#t="";#r=!1;#s=!1;#o="";#a=[];#i=0;constructor(e){this.#n=e}*feed(e){let t=0;for(this.#s&&e.length>0&&(this.#s=!1,e[0]===`
`&&(t=1));t<e.length;){this.#t===""&&e[t]===":"&&(this.#r=!0),qu.lastIndex=t;let n=qu.exec(e),r=n?n.index:e.length;if(this.#r||(this.#t+=e.slice(t,r)),!n){this.#e();return}let s=this.#t,i=this.#r;if(this.#t="",this.#r=!1,t=r+1,e[r]==="\r"&&(t===e.length?this.#s=!0:e[t]===`
`&&t++),i)continue;let o=this.#c(s);o&&(yield o)}}#c(e){if(e===""){let s=this.#a.length>0||this.#o?{event:this.#o,data:this.#a.join(`
`)}:void 0;return this.#o="",this.#a=[],this.#i=0,s}this.#i+=e.length+1,this.#e();let t=e.indexOf(":"),n=t===-1?e:e.slice(0,t),r=t===-1?"":e.slice(t+1);r[0]===" "&&(r=r.slice(1)),n==="event"?this.#o=r:n==="data"&&this.#a.push(r)}#e(){if(this.#i+this.#t.length>this.#n)throw new ie("GraphQL SSE message is too large")}};var Iy=16*1024*1024;async function*Xu(e,t,n){if(t.aborted&&($t(e.body),t.throwIfAborted()),!e.ok)throw $t(e.body),new ie(`GraphQL subscription failed: ${e.statusText} (${e.status})`,{reason:Mt(e.status)});if(e.headers.get("content-type")?.split(";",1)[0].trim().toLowerCase()!=="text/event-stream"||!e.body)throw $t(e.body),new ie("GraphQL subscription requires a text/event-stream response");n?.();let r=e.body.getReader(),s=new TextDecoder,i=new Hu(Iy),o=()=>{$t(r,t.reason)};t.addEventListener("abort",o,{once:!0});try{for(;;){let a;try{a=await r.read()}catch(c){throw t.throwIfAborted(),new ie("GraphQL subscription body could not be read",{reason:"Unavailable",cause:c})}t.throwIfAborted();for(let c of i.feed(s.decode(a.value,{stream:!a.done}))){if(t.throwIfAborted(),c.event==="complete")return;if(c.event&&c.event!=="next"&&c.event!=="message")continue;let l;try{l=JSON.parse(c.data)}catch(f){throw new ie("Invalid GraphQL subscription response",{cause:f})}yield l}if(a.done)return}}finally{t.removeEventListener("abort",o),$t(r),r.releaseLock()}}function Yu(e){return $r(e,[])}function $r(e,t){switch(typeof e){case"string":return JSON.stringify(e);case"function":return e.name?`[function ${e.name}]`:"[function]";case"object":return Oy(e,t);default:return String(e)}}function Oy(e,t){if(e===null)return"null";if(t.includes(e))return"[Circular]";let n=[...t,e];if(Ny(e)){let r=e.toJSON();if(r!==e)return typeof r=="string"?r:$r(r,n)}else if(Array.isArray(e))return Cy(e,n);return Ay(e,n)}function Ny(e){return typeof e.toJSON=="function"}function Ay(e,t){let n=Object.entries(e);return n.length===0?"{}":t.length>2?"["+_y(e)+"]":"{ "+n.map(([s,i])=>s+": "+$r(i,t)).join(", ")+" }"}function Cy(e,t){if(e.length===0)return"[]";if(t.length>2)return"[Array]";let n=Math.min(10,e.length),r=e.length-n,s=[];for(let i=0;i<n;++i)s.push($r(e[i],t));return r===1?s.push("... 1 more item"):r>1&&s.push(`... ${r} more items`),"["+s.join(", ")+"]"}function _y(e){let t=Object.prototype.toString.call(e).replace(/^\[object /,"").replace(/]$/,"");if(t==="Object"&&typeof e.constructor=="function"){let n=e.constructor.name;if(typeof n=="string"&&n!=="")return n}return t}var Fi={Name:[],Document:["definitions"],OperationDefinition:["description","name","variableDefinitions","directives","selectionSet"],VariableDefinition:["description","variable","type","defaultValue","directives"],Variable:["name"],SelectionSet:["selections"],Field:["alias","name","arguments","directives","selectionSet"],Argument:["name","value"],FragmentArgument:["name","value"],FragmentSpread:["name","arguments","directives"],InlineFragment:["typeCondition","directives","selectionSet"],FragmentDefinition:["description","name","variableDefinitions","typeCondition","directives","selectionSet"],IntValue:[],FloatValue:[],StringValue:[],BooleanValue:[],NullValue:[],EnumValue:[],ListValue:["values"],ObjectValue:["fields"],ObjectField:["name","value"],Directive:["name","arguments"],NamedType:["name"],ListType:["type"],NonNullType:["type"],SchemaDefinition:["description","directives","operationTypes"],OperationTypeDefinition:["type"],ScalarTypeDefinition:["description","name","directives"],ObjectTypeDefinition:["description","name","interfaces","directives","fields"],FieldDefinition:["description","name","arguments","type","directives"],InputValueDefinition:["description","name","type","defaultValue","directives"],InterfaceTypeDefinition:["description","name","interfaces","directives","fields"],UnionTypeDefinition:["description","name","directives","types"],EnumTypeDefinition:["description","name","directives","values"],EnumValueDefinition:["description","name","directives"],InputObjectTypeDefinition:["description","name","directives","fields"],DirectiveDefinition:["description","name","arguments","directives","locations"],SchemaExtension:["directives","operationTypes"],DirectiveExtension:["name","directives"],ScalarTypeExtension:["name","directives"],ObjectTypeExtension:["name","interfaces","directives","fields"],InterfaceTypeExtension:["name","interfaces","directives","fields"],UnionTypeExtension:["name","directives","types"],EnumTypeExtension:["name","directives","values"],InputObjectTypeExtension:["name","directives","fields"],TypeCoordinate:["name"],MemberCoordinate:["name","memberName"],ArgumentCoordinate:["name","fieldName","argumentName"],DirectiveCoordinate:["name"],DirectiveArgumentCoordinate:["name","argumentName"]},MI=new Set(Object.keys(Fi));function Gi(e){return e===9||e===32}function Qu(e,t){let n=e.replaceAll('"""','\\"""'),r=n.split(/\r\n|[\n\r]/g),s=r.length===1,i=r.length>1&&r.slice(1).every(h=>h.length===0||Gi(h.charCodeAt(0))),o=n.endsWith('\\"""'),a=e.endsWith('"')&&!o,c=e.endsWith("\\"),l=a||c,f=!t?.minimize&&(!s||e.length>70||l||i||o),d="",p=s&&Gi(e.charCodeAt(0));return(f&&!p||i)&&(d+=`
`),d+=n,(f||l)&&(d+=`
`),'"""'+d+'"""'}function Zu(e){return`"${e.replace(Ry,Dy)}"`}var Ry=/[\x00-\x1f\x22\x5c\x7f-\x9f]/g;function Dy(e){return xy[e.charCodeAt(0)]}var xy=["\\u0000","\\u0001","\\u0002","\\u0003","\\u0004","\\u0005","\\u0006","\\u0007","\\b","\\t","\\n","\\u000B","\\f","\\r","\\u000E","\\u000F","\\u0010","\\u0011","\\u0012","\\u0013","\\u0014","\\u0015","\\u0016","\\u0017","\\u0018","\\u0019","\\u001A","\\u001B","\\u001C","\\u001D","\\u001E","\\u001F","","",'\\"',"","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","\\\\","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","","\\u007F","\\u0080","\\u0081","\\u0082","\\u0083","\\u0084","\\u0085","\\u0086","\\u0087","\\u0088","\\u0089","\\u008A","\\u008B","\\u008C","\\u008D","\\u008E","\\u008F","\\u0090","\\u0091","\\u0092","\\u0093","\\u0094","\\u0095","\\u0096","\\u0097","\\u0098","\\u0099","\\u009A","\\u009B","\\u009C","\\u009D","\\u009E","\\u009F"];function Ku(e,t){let n=[],r={parent:[e],keys:void 0,results:[],index:-1},s;do{let i;r.index++;let o=r.keys===void 0?r.parent.length:r.keys.length;if(r.index===o)s=r.results,i=r.keys===void 0?void 0:r.results.kind,r=n.pop();else{if(s=r.keys===void 0?r.parent[r.index]:r.parent[r.keys[r.index]],s==null&&n.length!==0)continue;if(Array.isArray(s)){if(s.length!==0){n.push(r),r={parent:s,keys:void 0,results:[],index:-1};continue}}else{let a=s;i=a?.kind;let c=typeof i=="string"?Fi[i]:void 0;if(!Array.isArray(c))throw new Error(`Invalid AST Node: ${Yu(s)}.`);if(c.length!==0){n.push(r),r={parent:a,keys:c,results:{...a},index:-1};continue}}}if(i!==void 0){let a=t[i];s=a?.(s)}r.keys===void 0?r.results.push(s):r.results[r.keys[r.index]]=s}while(n.length!==0);return s}function Fr(e,t){return jy(Ku(e,By),t?.maxIndentDepth??1/0)}var Wi=80,ke=class e{constructor(t="",n=!1){this.next=void 0,this.tail=this,this.indentBefore=!1,this.dedentAfter=!1,this.length=t.length,this.lines=t.includes(`
`)?t.split(`
`):t,this.newlines=typeof this.lines=="string"?0:this.lines.length-1,this.isBlockString=n}append(t){if(t.length===0)return this;let n=typeof t=="string"?new e(t):t;return this.tail.next=n,this.tail=n.tail,this.length+=n.length,this.newlines+=n.newlines,this}indent(){return this.length===0?this:(this.indentBefore=!0,this.tail.dedentAfter=!0,this.length+=2*(this.newlines+1),this)}},Ji=new ke;function jy(e,t){let n="",r="",s=0,i="",o=e;for(;o!==void 0;){let a=o.lines;if(o.indentBefore&&(s<t&&(i+="  ",r+="  "),s++),typeof a=="string")r+=a;else{r+=a[0];let c=!o.isBlockString&&s>=t?" ":`
`+i;for(let l=1;l<a.length;l++)n+=r,r=c+a[l]}o.dedentAfter&&(s--,i=i.slice(0,s*2)),o=o.next}return n+r}var By={Name:e=>new ke(e.value),Variable:e=>y(["$",e.name]),Document:e=>y(e.definitions,`

`),OperationDefinition(e){let t=zi(e.variableDefinitions)?C(`(
`,y(e.variableDefinitions,`
`),`
)`):C("(",y(e.variableDefinitions,", "),")"),n=y([C("",e.description,`
`),y([e.operation,y([e.name,t]),y(e.directives," ")]," ")]);return y([e.operation==="query"&&n.length===e.operation.length?"":y([n," "]),e.selectionSet])},VariableDefinition:({variable:e,type:t,defaultValue:n,directives:r,description:s})=>y([C("",s,`
`),e,": ",t,C(" = ",n),C(" ",y(r," "))]),SelectionSet:({selections:e})=>e.length===0?new ke("{}"):_e(e),Field({alias:e,name:t,arguments:n,directives:r,selectionSet:s}){let i=y([C("",e,": "),t],"");return y([el(i,n),C(" ",y(r," ")),C(" ",s)])},Argument:({name:e,value:t})=>y([e,": ",t]),FragmentArgument:({name:e,value:t})=>y([e,": ",t]),FragmentSpread:({name:e,arguments:t,directives:n})=>{let r=y(["...",e]);return y([el(r,t),C(" ",y(n," "))])},InlineFragment:({typeCondition:e,directives:t,selectionSet:n})=>y(["...",C("on ",e),y(t," "),n]," "),FragmentDefinition:({name:e,typeCondition:t,variableDefinitions:n,directives:r,selectionSet:s,description:i})=>y([C("",i,`
`),"fragment ",e,C("(",y(n,", "),")")," on ",t," ",C("",y(r," ")," "),s]),IntValue:({value:e})=>new ke(e),FloatValue:({value:e})=>new ke(e),StringValue:({value:e,block:t})=>new ke(t===!0?Qu(e):Zu(e),t===!0),BooleanValue:({value:e})=>new ke(e?"true":"false"),NullValue:()=>new ke("null"),EnumValue:({value:e})=>new ke(e),ListValue:({values:e})=>2+qi(e,", ")>Wi?C(`[
`,y(e,`
`).indent(),`
]`):y(["[",y(e,", "),"]"]),ObjectValue:({fields:e})=>4+qi(e,", ")>Wi?_e(e):y(["{ ",y(e,", ")," }"]),ObjectField:({name:e,value:t})=>y([e,": ",t]),Directive:({name:e,arguments:t})=>y(["@",e,C("(",y(t,", "),")")]),NamedType:({name:e})=>e,ListType:({type:e})=>y(["[",e,"]"]),NonNullType:({type:e})=>y([e,"!"]),SchemaDefinition:({description:e,directives:t,operationTypes:n})=>y([C("",e,`
`),y(["schema",y(t," "),_e(n)]," ")]),OperationTypeDefinition:({operation:e,type:t})=>y([e,": ",t]),ScalarTypeDefinition:({description:e,name:t,directives:n})=>y([C("",e,`
`),y(["scalar",t,y(n," ")]," ")]),ObjectTypeDefinition:({description:e,name:t,interfaces:n,directives:r,fields:s})=>y([C("",e,`
`),y(["type",t,C("implements ",y(n," & ")),y(r," "),_e(s)]," ")]),FieldDefinition:({description:e,name:t,arguments:n,type:r,directives:s})=>y([C("",e,`
`),t,zi(n)?C(`(
`,y(n,`
`).indent(),`
)`):C("(",y(n,", "),")"),": ",r,C(" ",y(s," "))]),InputValueDefinition:({description:e,name:t,type:n,defaultValue:r,directives:s})=>y([C("",e,`
`),t,": ",n,C(" = ",r),C(" ",y(s," "))]),InterfaceTypeDefinition:({description:e,name:t,interfaces:n,directives:r,fields:s})=>y([C("",e,`
`),y(["interface",t,C("implements ",y(n," & ")),y(r," "),_e(s)]," ")]),UnionTypeDefinition:({description:e,name:t,directives:n,types:r})=>y([C("",e,`
`),y(["union",t,y(n," "),C("= ",y(r," | "))]," ")]),EnumTypeDefinition:({description:e,name:t,directives:n,values:r})=>y([C("",e,`
`),y(["enum",t,y(n," "),_e(r)]," ")]),EnumValueDefinition:({description:e,name:t,directives:n})=>y([C("",e,`
`),y([t,y(n," ")]," ")]),InputObjectTypeDefinition:({description:e,name:t,directives:n,fields:r})=>y([C("",e,`
`),y(["input",t,y(n," "),_e(r)]," ")]),DirectiveDefinition:({description:e,name:t,arguments:n,directives:r,repeatable:s,locations:i})=>y([C("",e,`
`),"directive @",t,zi(n)?C(`(
`,y(n,`
`).indent(),`
)`):C("(",y(n,", "),")"),C(" ",y(r," ")),s?" repeatable":""," on ",y(i," | ")]),SchemaExtension:({directives:e,operationTypes:t})=>y(["extend schema",y(e," "),_e(t)]," "),ScalarTypeExtension:({name:e,directives:t})=>y(["extend scalar",e,y(t," ")]," "),ObjectTypeExtension:({name:e,interfaces:t,directives:n,fields:r})=>y(["extend type",e,C("implements ",y(t," & ")),y(n," "),_e(r)]," "),InterfaceTypeExtension:({name:e,interfaces:t,directives:n,fields:r})=>y(["extend interface",e,C("implements ",y(t," & ")),y(n," "),_e(r)]," "),UnionTypeExtension:({name:e,directives:t,types:n})=>y(["extend union",e,y(t," "),C("= ",y(n," | "))]," "),EnumTypeExtension:({name:e,directives:t,values:n})=>y(["extend enum",e,y(t," "),_e(n)]," "),InputObjectTypeExtension:({name:e,directives:t,fields:n})=>y(["extend input",e,y(t," "),_e(n)]," "),DirectiveExtension:({name:e,directives:t})=>y([y(["extend directive @",e]),y(t," ")]," "),TypeCoordinate:({name:e})=>e,MemberCoordinate:({name:e,memberName:t})=>y([e,C(".",t)]),ArgumentCoordinate:({name:e,fieldName:t,argumentName:n})=>y([e,C(".",t),C("(",n,":)")]),DirectiveCoordinate:({name:e})=>y(["@",e]),DirectiveArgumentCoordinate:({name:e,argumentName:t})=>y(["@",e,C("(",t,":)")])};function y(e,t=""){if(e==null||e.length===0)return Ji;let n=Ji;for(let r of e)r===void 0||r.length===0||(n.length===0?n=typeof r=="string"?new ke(r):r:(t!==""&&n.append(t),n.append(r)));return n}function qi(e,t){let n=0;for(let r of e)r.length!==0&&(n+=(n===0?0:t.length)+r.length);return n}function _e(e){return C(`{
`,y(e,`
`).indent(),`
}`)}function C(e,t,n=""){return t!=null&&t.length!==0?e===""?t.append(n):new ke(e).append(t).append(n):Ji}function zi(e){return e?.some(t=>t.newlines!==0)??!1}function el(e,t){return t==null||t.length===0?e:y([e,e.length+qi(t,", ")+2>Wi?C(`(
`,y(t,`
`).indent(),`
)`):C("(",y(t,", "),")")])}function tl(e){return JSON.stringify({query:typeof e.query=="string"||e.query instanceof String?String(e.query):Fr(e.query),variables:e.variables,extensions:e.extensions,operationName:e.operationName})}function Py(e){let t=e.search(/[?#]/),n=t===-1?e:e.slice(0,t),r=t===-1?"":e.slice(t);return`${n.replace(/\/$/,"")}/subscriptions${r}`}var Uy=Symbol.for("@mysten/SuiGraphQLClient");var Hi=class extends Vn{#n;#t;#r;#s;#o;get mvr(){return this.core.mvr}get[Uy](){return!0}constructor({url:e,subscriptionUrl:t=Py(e),fetch:n=fetch,headers:r={},queries:s={},network:i,mvr:o,restrictedMoveCalls:a}){super({network:i}),Ps(e,"SuiGraphQLClient url"),Ps(t,"SuiGraphQLClient subscriptionUrl"),this.#n=e,this.#t=t,this.#r=s,this.#s=r,this.#o=(...c)=>n(...c),this.core=new Gu({graphqlClient:this,mvr:o,restrictedMoveCalls:a,subscribe:(c,l)=>this.#a(c,l)})}async query(e){let t=await this.#e(this.#n,{method:"POST",headers:this.#c({"Content-Type":"application/json"}),body:tl(e),signal:e.signal});if(!t.ok)throw new ie(`GraphQL request failed: ${t.statusText} (${t.status})`,{reason:Mt(t.status)});let n;try{n=await t.text()}catch(r){throw e.signal?.throwIfAborted(),new ie("GraphQL response body could not be read",{reason:"Unavailable",cause:r})}try{return JSON.parse(n)}catch(r){throw new ie("Invalid GraphQL response",{cause:r})}}subscribe(e){return this.#a(e)}#a(e,t){return $n(n=>this.#i(e,n,t),e.signal)}async*#i(e,t,n){yield*Xu(await this.#e(this.#t,{method:"POST",headers:this.#c({"Content-Type":"application/json",Accept:"text/event-stream"}),body:tl(e),signal:t}),t,n)}#c(e){let t=new Headers({...e,...this.#s});return t.has(Us)||t.set(Us,String(141)),t}async#e(e,t){try{return await this.#o(e,t)}catch(n){throw t.signal?.throwIfAborted(),n instanceof TypeError?new ie("GraphQL network request failed",{reason:"Unavailable",cause:n}):n}}async execute(e,t){return this.query({...t,query:this.#r[e]})}getObjects(e){return this.core.getObjects(e)}getObject(e){return this.core.getObject(e)}listCoins(e){return this.core.listCoins(e)}listOwnedObjects(e){return this.core.listOwnedObjects(e)}getBalance(e){return this.core.getBalance(e)}listBalances(e){return this.core.listBalances(e)}getCoinMetadata(e){return this.core.getCoinMetadata(e)}getTransaction(e){return this.core.getTransaction(e)}executeTransaction(e){return this.core.executeTransaction(e)}signAndExecuteTransaction(e){return this.core.signAndExecuteTransaction(e)}waitForTransaction(e){return this.core.waitForTransaction(e)}simulateTransaction(e){return this.core.simulateTransaction(e)}getReferenceGasPrice(e){return this.core.getReferenceGasPrice(e)}getCurrentSystemState(e){return this.core.getCurrentSystemState(e)}getProtocolConfig(e){return this.core.getProtocolConfig(e)}getChainIdentifier(e){return this.core.getChainIdentifier(e)}listDynamicFields(e){return this.core.listDynamicFields(e)}getDynamicField(e){return this.core.getDynamicField(e)}getAddressAliases(e){return this.core.getAddressAliases(e)}getDynamicObjectField(e){return this.core.getDynamicObjectField(e)}listTransactions(e){return this.core.listTransactions(e)}listEvents(e){return this.core.listEvents(e)}listCheckpoints(e){return this.core.listCheckpoints(e)}streamCheckpoints(e){return this.core.streamCheckpoints(e)}streamTransactions(e){return this.core.streamTransactions(e)}streamEvents(e){return this.core.streamEvents(e)}getMoveFunction(e){return this.core.getMoveFunction(e)}resolveTransactionPlugin(){return this.core.resolveTransactionPlugin()}verifySignature(e){return this.core.verifySignature(e)}verifyZkLoginSignature(e){return this.core.verifyZkLoginSignature(e)}defaultNameServiceName(e){return this.core.defaultNameServiceName(e)}resolveNameServiceAddress(e){return this.core.resolveNameServiceAddress(e)}};function nl(e){let t=e.split("::");if(t.length!==3)throw new Error(`Invalid type name format: ${e}`);return{package:t[0],module:t[1],name:t[2]}}function rl(e){if(e.body.$kind!=="datatype")return!1;let{package:t,module:n,name:r}=nl(e.body.datatype.typeName);return S(t)===sr&&n==="tx_context"&&r==="TxContext"}function Gr(e){switch(e.$kind){case"address":return I.Address;case"bool":return I.Bool;case"u8":return I.U8;case"u16":return I.U16;case"u32":return I.U32;case"u64":return I.U64;case"u128":return I.U128;case"u256":return I.U256;case"vector":{if(e.vector.$kind==="u8")return I.byteVector().transform({input:n=>typeof n=="string"?new TextEncoder().encode(n):n,output:n=>n});let t=Gr(e.vector);return t?I.vector(t):null}case"datatype":{let{package:t,module:n,name:r}=nl(e.datatype.typeName),s=S(t);if(s===rr){if(n==="ascii"&&r==="String")return I.String;if(n==="string"&&r==="String")return I.String;if(n==="option"&&r==="Option"){let i=Gr(e.datatype.typeParameters[0]);return i?I.vector(i):null}}return s===sr&&n==="object"&&r==="ID"?I.Address:null}case"typeParameter":case"unknown":return null}}function Ly(e){return{$kind:"Pure",Pure:{bytes:e instanceof Uint8Array?F(e):e.toBase64()}}}var Y={Pure:Ly,ObjectRef({objectId:e,digest:t,version:n}){return{$kind:"Object",Object:{$kind:"ImmOrOwnedObject",ImmOrOwnedObject:{digest:t,version:n,objectId:S(e)}}}},SharedObjectRef({objectId:e,mutable:t,initialSharedVersion:n}){return{$kind:"Object",Object:{$kind:"SharedObject",SharedObject:{mutable:t,initialSharedVersion:n,objectId:S(e)}}}},ReceivingRef({objectId:e,digest:t,version:n}){return{$kind:"Object",Object:{$kind:"Receiving",Receiving:{digest:t,version:n,objectId:S(e)}}}},FundsWithdrawal({reservation:e,typeArg:t,withdrawFrom:n}){return{$kind:"FundsWithdrawal",FundsWithdrawal:{reservation:e,typeArg:t,withdrawFrom:n}}}};var Z={MoveCall(e){let[t,n="",r=""]="target"in e?e.target.split("::"):[e.package,e.module,e.function];return{$kind:"MoveCall",MoveCall:{package:t,module:n,function:r,typeArguments:e.typeArguments??[],arguments:e.arguments??[]}}},TransferObjects(e,t){return{$kind:"TransferObjects",TransferObjects:{objects:e.map(n=>P(W,n)),address:P(W,t)}}},SplitCoins(e,t){return{$kind:"SplitCoins",SplitCoins:{coin:P(W,e),amounts:t.map(n=>P(W,n))}}},MergeCoins(e,t){return{$kind:"MergeCoins",MergeCoins:{destination:P(W,e),sources:t.map(n=>P(W,n))}}},Publish({modules:e,dependencies:t}){return{$kind:"Publish",Publish:{modules:e.map(n=>typeof n=="string"?n:F(new Uint8Array(n))),dependencies:t.map(n=>fn(n))}}},Upgrade({modules:e,dependencies:t,package:n,ticket:r}){return{$kind:"Upgrade",Upgrade:{modules:e.map(s=>typeof s=="string"?s:F(new Uint8Array(s))),dependencies:t.map(s=>fn(s)),package:n,ticket:P(W,r)}}},MakeMoveVec({type:e,elements:t}){return{$kind:"MakeMoveVec",MakeMoveVec:{type:e??null,elements:t.map(n=>P(W,n))}}},Intent({name:e,inputs:t={},data:n={}}){return{$kind:"$Intent",$Intent:{name:e,inputs:Object.fromEntries(Object.entries(t).map(([r,s])=>[r,Array.isArray(s)?s.map(i=>P(W,i)):P(W,s)])),data:n}}}};var Re="AllowanceBalance",De="CoinWithBalance";function zr(e){let t=!1;return e.mapArguments(n=>(n.$kind==="GasCoin"&&(t=!0),n)),t}var Vy=S("0xacc"),$y=Ne.parseFromStr("0x2::accumulator::Key<0x2::balance::Balance<0x2::sui::SUI>>"),Fy=new Uint8Array([172,172,172,172,172,172,172,172,172,172,172,172,172,172,172,172,172,172,172,172]);function Gy(e,t){let n=wt(Gt(Vy,$y,I.Address.serialize(e).toBytes()).slice(2)),r=$e(t);if(r.length!==32)throw new Error(`Invalid chain identifier length: expected 32 bytes, got ${r.length}`);let s=new Uint8Array(32);for(let i=0;i<32;i++)s[i]=n[i]^r[i];return`0x${Te(s)}`}function sl(e,t,n,r){let s=new Uint8Array(32),i=new DataView(s.buffer);i.setBigUint64(0,e,!0);let o=Number(r);if(!Number.isSafeInteger(o)||o<0||o>4294967295)throw new Error(`Epoch ${r} out of u32 range for coin reservation digest`);return i.setUint32(8,o,!0),s.set(Fy,12),P(Ue,{objectId:Gy(t,n),version:"0",digest:Ie(s)})}var zy=50,il=256,Wy=1000n,Jy=5e10;function qy(e,t=1n){let n=Wy*BigInt(t),r=BigInt(e.computationCost)+n,s=r+BigInt(e.storageCost)-BigInt(e.storageRebate);return String(s>r?s:r)}function Hy(e){if(!e.client)throw new Error("No sui client passed to Transaction#build, but transaction data was not sufficient to build offline.");return e.client}async function ol(e,t,n){let r=Hy(t),s=!t.onlyTransactionKind&&!e.gasData.price,i=!t.onlyTransactionKind&&!e.gasData.payment,o=e.gasData.owner??e.sender,a=zr(e),c=0n,l=o?S(o):null;for(let k of e.inputs){if(k.$kind!=="FundsWithdrawal"||!l||H(k.FundsWithdrawal.typeArg.Balance)!==Vt)continue;let D=k.FundsWithdrawal.withdrawFrom,re=D.SenderAllowance?D.SenderAllowance.funder:D.Sender?e.sender:o;re&&S(re)===l&&k.FundsWithdrawal.reservation.$kind==="MaxAmountU64"&&(c+=BigInt(k.FundsWithdrawal.reservation.MaxAmountU64))}let f=!t.onlyTransactionKind&&!e.expiration&&!e.gasData.budget,d=s||i&&a||f,p=i&&a||f,[,h,v,E,w]=await Promise.all([Ky(e,r),d?r.core.getCurrentSystemState():null,i&&o?r.core.getBalance({owner:o}):null,i&&o?r.core.listCoins({owner:o,coinType:Vt}):null,p?r.core.getChainIdentifier():null]);if(await Zy(e,r),!t.onlyTransactionKind){let k=h?.systemState??null,D=w?.chainIdentifier??null;if(k&&!e.gasData.price&&(e.gasData.price=k.referenceGasPrice),await Xy(e,r,f&&k&&D?al(k,D):void 0),i){if(!v||!E)throw new Error("Could not resolve gas payment: a gas owner or sender must be set to fetch balance and coins.");Yy({transactionData:e,balance:v,coins:E,usesGasCoin:a,withdrawals:c,gasPayer:o,chainIdentifier:D,epoch:k?.epoch??null})}!e.expiration&&e.gasData.payment?.length===0&&await Qy(e,r,k,D)}return await n()}async function Xy(e,t,n){if(e.gasData.budget)return;let r=await t.core.simulateTransaction({transaction:e.build({overrides:{gasData:{budget:String(Jy),payment:[]},...n&&{expiration:n}}}),include:{effects:!0},doGasSelection:!1});if(r.$kind==="FailedTransaction"){let s=r.FailedTransaction.status.error??void 0;throw new Ln(`Transaction resolution failed: ${s?.message??"Unknown error"}`,{cause:r,executionError:s})}e.gasData.budget=qy(r.Transaction.effects.gasUsed,e.gasData.price?String(e.gasData.price):void 0)}function Yy({transactionData:e,balance:t,coins:n,usesGasCoin:r,withdrawals:s,gasPayer:i,chainIdentifier:o,epoch:a}){let c=BigInt(e.gasData.budget),l=BigInt(t.balance.addressBalance);if(c===0n||!r&&l>=c+s){e.gasData.payment=[];return}let f=n.objects.filter(h=>!e.inputs.find(v=>v.Object?.ImmOrOwnedObject?h.objectId===v.Object.ImmOrOwnedObject.objectId:!1)),d=f.map(h=>({objectId:h.objectId,digest:h.digest,version:h.version})),p=l-s;if(r&&p>0n&&o&&a)e.gasData.payment=[sl(p,i,o,a),...d.slice(0,il-1)];else if(f.length)e.gasData.payment=d.slice(0,il);else throw new Error("No valid gas coins found for the transaction.")}async function Qy(e,t,n,r=null){let[s,i]=await Promise.all([r??t.core.getChainIdentifier().then(o=>o.chainIdentifier),n??t.core.getCurrentSystemState().then(o=>o.systemState)]);e.expiration=al(i,s)}function al(e,t){let n=BigInt(e.epoch);return{$kind:"ValidDuring",ValidDuring:{minEpoch:String(n),maxEpoch:String(n+1n),minTimestamp:null,maxTimestamp:null,chain:t,nonce:Math.random()*4294967296>>>0}}}async function Zy(e,t){let n=e.inputs.filter(f=>f.UnresolvedObject&&!(f.UnresolvedObject.version||f.UnresolvedObject?.initialSharedVersion)),r=[...new Set(n.map(f=>fn(f.UnresolvedObject.objectId)))],s=r.length?dt(r,zy):[],i=(await Promise.all(s.map(f=>t.core.getObjects({objectIds:f})))).flatMap(f=>f.objects),o=new Map(r.map((f,d)=>[f,i[d]])),a=Array.from(o).filter(([f,d])=>d instanceof Error).map(([f,d])=>d.message);if(a.length)throw new Error(`The following input objects are invalid: ${a.join(", ")}`);let c=i.map(f=>{if(f instanceof Error)throw new Error(`Failed to fetch object: ${f.message}`);let d=f.owner,p=d&&typeof d=="object"?d.$kind==="Shared"?d.Shared.initialSharedVersion:d.$kind==="ConsensusAddressOwner"?d.ConsensusAddressOwner.startVersion:null:null;return{objectId:f.objectId,digest:f.digest,version:f.version,initialSharedVersion:p}}),l=new Map(r.map((f,d)=>[f,c[d]]));for(let[f,d]of e.inputs.entries()){if(!d.UnresolvedObject)continue;let p,h=S(d.UnresolvedObject.objectId),v=l.get(h);d.UnresolvedObject.initialSharedVersion??v?.initialSharedVersion?p=Y.SharedObjectRef({objectId:h,initialSharedVersion:d.UnresolvedObject.initialSharedVersion||v?.initialSharedVersion,mutable:d.UnresolvedObject.mutable||eg(e,f)}):tg(e,f)&&(p=Y.ReceivingRef({objectId:h,digest:d.UnresolvedObject.digest??v?.digest,version:d.UnresolvedObject.version??v?.version})),e.inputs[e.inputs.indexOf(d)]=p??Y.ObjectRef({objectId:h,digest:d.UnresolvedObject.digest??v?.digest,version:d.UnresolvedObject.version??v?.version})}}async function Ky(e,t){let{inputs:n,commands:r}=e,s=[],i=new Set;r.forEach(a=>{if(a.MoveCall){if(a.MoveCall._argumentTypes)return;if(a.MoveCall.arguments.map(c=>c.$kind==="Input"?e.inputs[c.Input]:null).some(c=>c?.UnresolvedPure||c?.UnresolvedObject&&typeof c?.UnresolvedObject.mutable!="boolean")){let c=`${a.MoveCall.package}::${a.MoveCall.module}::${a.MoveCall.function}`;i.add(c),s.push(a.MoveCall)}}});let o=new Map;i.size>0&&await Promise.all([...i].map(async a=>{let[c,l,f]=a.split("::"),{function:d}=await t.core.getMoveFunction({packageId:c,moduleName:l,name:f});o.set(a,d.parameters)})),s.length&&await Promise.all(s.map(async a=>{let c=o.get(`${a.package}::${a.module}::${a.function}`);c&&(a._argumentTypes=c.length>0&&rl(c.at(-1))?c.slice(0,c.length-1):c)})),r.forEach(a=>{if(!a.MoveCall)return;let c=a.MoveCall,l=`${c.package}::${c.module}::${c.function}`,f=c._argumentTypes;if(f){if(f.length!==a.MoveCall.arguments.length)throw new Error(`Incorrect number of arguments for ${l}`);f.forEach((d,p)=>{let h=c.arguments[p];if(h.$kind!=="Input")return;let v=n[h.Input];if(!v.UnresolvedPure&&!v.UnresolvedObject)return;let E=v.UnresolvedPure?.value??v.UnresolvedObject?.objectId,w=Gr(d.body);if(w){h.type="pure",n[n.indexOf(v)]=Y.Pure(w.serialize(E));return}if(typeof E!="string")throw new Error(`Expect the argument to be an object id string, got ${JSON.stringify(E,null,2)}`);h.type="object";let k=v.UnresolvedPure?{$kind:"UnresolvedObject",UnresolvedObject:{objectId:E}}:v;n[h.Input]=k})}})}function eg(e,t){let n=!1;return e.getInputUses(t,(r,s)=>{if(s.MoveCall&&s.MoveCall._argumentTypes){let i=s.MoveCall.arguments.indexOf(r);n=s.MoveCall._argumentTypes[i].reference!=="immutable"||n}(s.$kind==="MakeMoveVec"||s.$kind==="MergeCoins"||s.$kind==="SplitCoins"||s.$kind==="TransferObjects")&&(n=!0)}),n}function tg(e,t){let n=!1;return e.getInputUses(t,(r,s)=>{if(s.MoveCall&&s.MoveCall._argumentTypes){let i=s.MoveCall.arguments.indexOf(r);n=rg(s.MoveCall._argumentTypes[i])||n}}),n}var ng="0x0000000000000000000000000000000000000000000000000000000000000002::transfer::Receiving";function rg(e){return e.body.$kind!=="datatype"?!1:e.body.datatype.typeName===ng}function Xi(e,t){if(e.inputs.some(n=>n.UnresolvedObject||n.UnresolvedPure))return!0;if(!t.onlyTransactionKind){if(!e.gasData.price||!e.gasData.budget)return!0;if(e.gasData.payment){if(e.gasData.payment.length===0&&!e.expiration)return!0}else if(!(t.assumeSufficientAddressBalances&&!zr(e))||e.expiration?.$kind!=="ValidDuring"&&e.expiration?.$kind!=="Validity")return!0}return!1}async function ll(e,t,n){return sg(e),Xi(e,t)?(Wr(t).core?.resolveTransactionPlugin()??ol)(e,t,async()=>{await cl(e),await n()}):(!t.onlyTransactionKind&&!e.gasData.payment&&(e.gasData.payment=[]),await cl(e),n())}function cl(e){e.inputs.forEach((t,n)=>{if(t.$kind!=="Object"&&t.$kind!=="Pure"&&t.$kind!=="FundsWithdrawal")throw new Error(`Input at index ${n} has not been resolved.  Expected a Pure, Object, or FundsWithdrawal input, but found ${JSON.stringify(t)}`)})}function Wr(e){if(!e.client)throw new Error("No sui client passed to Transaction#build, but transaction data was not sufficient to build offline.");return e.client}function sg(e){for(let t of e.commands)switch(t.$kind){case"SplitCoins":t.SplitCoins.amounts.forEach(n=>{ul(n,I.U64,e)});break;case"TransferObjects":ul(t.TransferObjects.address,I.Address,e);break}}function ul(e,t,n){if(e.$kind!=="Input")return;let r=n.inputs[e.Input];r.$kind==="UnresolvedPure"&&(n.inputs[e.Input]=Y.Pure(t.serialize(r.UnresolvedPure.value)))}var fl=g({objectId:N(),funder:z(N()),appType:z(N()),type:N(),amount:N(),outputKind:In(["coin","balance"])}),ig=I.struct("AllowanceMetadata",{id:I.Address,funder:I.Address,spender:I.option(I.Address),app:I.option(I.string())});function Yi({allowance:e,amount:t,type:n="0x2::sui::SUI",outputKind:r}){I.U64.validate(t);let s=S(typeof e=="string"?e:e.objectId),i=typeof e=="string"?{objectId:s}:e;return o=>(o.addIntentResolver(Re,Tt),o.add(Z.Intent({name:Re,inputs:{allowance:o.object(s),clock:o.object.clock(),...i.app?{permit:o.object(i.app.permit)}:{}},data:{objectId:s,funder:i.funder?S(i.funder):void 0,appType:i.app?H(i.app.type):void 0,type:H(n),amount:String(t),outputKind:r}})))}var dl=async(e,t,n)=>{let r=new Set,s=new Set;for(let c of e.commands){if(c.$kind!=="$Intent"||c.$Intent.name!==Re)continue;let l=P(fl,c.$Intent.data);l.funder||r.add(l.objectId);for(let f of[l.type,l.appType])f&&ge(f)&&s.add(f)}let[i,o]=await Promise.all([s.size?Wr(t).core.mvr.resolve({types:[...s]}):void 0,r.size?Wr(t).core.getObjects({objectIds:[...r],include:{content:!0}}).then(c=>c.objects):[]]),a=new Map;for(let c of o){if(c instanceof Error)throw c;a.set(c.objectId,c)}for(let c=0;c<e.commands.length;c++){let l=e.commands[c];if(l.$kind!=="$Intent"||l.$Intent.name!==Re)continue;let f=P(fl,l.$Intent.data);if(ge(f.type)){let E=i?.types[f.type];if(!E)throw new Error(`No resolution found for type: ${f.type}`);f.type=H(E.type)}if(f.appType&&ge(f.appType)){let E=i?.types[f.appType];if(!E)throw new Error(`No resolution found for type: ${f.appType}`);f.appType=H(E.type)}let d=f.funder;if(!d){let E=a.get(f.objectId),w=H(`0x2::allowance::Allowance<0x2::balance::Balance<${f.type}>>`);if(!E||E.type!==w||E.owner.$kind!=="Shared")throw new Error(`Expected a shared ${w} allowance at ${f.objectId}`);let k=ig.parse(E.content);if(k.app!==null&&!f.appType)throw new Error(`Allowance ${f.objectId} is app-bound; pass allowance.app with the app type and SpendPermit`);if(f.appType&&(k.app===null||H(k.app)!==f.appType))throw new Error(`Allowance ${f.objectId} is not bound to app ${f.appType}`);d=k.funder;let D=l.$Intent.inputs.allowance;D.$kind==="Input"&&(e.inputs[D.Input]=Y.SharedObjectRef({objectId:f.objectId,initialSharedVersion:E.owner.Shared.initialSharedVersion,mutable:!0}))}let p=l.$Intent.inputs.allowance;if(p.$kind==="Input"){let E=e.inputs[p.Input];E.Object?.SharedObject&&(E.Object.SharedObject.mutable=!0),E.UnresolvedObject&&(E.UnresolvedObject.mutable=!0)}let h=e.addInput("withdrawal",Y.FundsWithdrawal({reservation:{$kind:"MaxAmountU64",MaxAmountU64:f.amount},typeArg:{$kind:"Balance",Balance:f.type},withdrawFrom:{$kind:"SenderAllowance",SenderAllowance:{funder:d,allowance:f.objectId}}})),v=[Z.MoveCall({target:f.appType?"0x2::allowance::app_balance_spend":"0x2::allowance::balance_spend",typeArguments:f.appType?[f.type,f.appType]:[f.type],arguments:[l.$Intent.inputs.allowance,...f.appType?[l.$Intent.inputs.permit]:[],h,l.$Intent.inputs.clock]})];f.outputKind==="coin"&&v.push(Z.MoveCall({target:"0x2::coin::from_balance",typeArguments:[f.type],arguments:[{$kind:"Result",Result:c}]})),e.replaceCommand(c,v,{NestedResult:[c+v.length-1,0]}),c+=v.length-1}return n()};async function Tt(e,t,n){let r=new Set(t.intentNames??[Re,De]),s=i=>r.has(i)&&!t.supportedIntents?.includes(i)&&e.commands.some(o=>o.$Intent?.name===i);s(Re)&&await dl(e,t,async()=>{}),s(De)&&await pl(e,t,async()=>{}),await n()}var ut=H("0x2::sui::SUI");function hl({type:e=ut,balance:t,useGasCoin:n=!0}){let r=null;return s=>{if(r)return r;s.addIntentResolver(De,Tt);let i=e==="gas"?e:H(e);return r=s.add(Z.Intent({name:De,inputs:{},data:{type:i===ut&&n?"gas":i,balance:BigInt(t),outputKind:"coin"}})),r}}function yl({type:e=ut,balance:t,useGasCoin:n=!0}){let r=null;return s=>{if(r)return r;s.addIntentResolver(De,Tt);let i=e==="gas"?e:H(e);return r=s.add(Z.Intent({name:De,inputs:{},data:{type:i===ut&&n?"gas":i,balance:BigInt(t),outputKind:"balance"}})),r}}var ml=g({type:N(),balance:U(ee([Yt(),N(),U(G(),q())]),Nt(e=>BigInt(e))),outputKind:z(In(["coin","balance"]))});async function pl(e,t,n){let r=new Set,s=new Map,i=new Map;if(!e.sender)throw new Error("Sender must be set to resolve CoinWithBalance");if(e.commands.some(w=>w.$Intent?.name===Re))throw new Error("Resolve AllowanceBalance together with CoinWithBalance, or preserve both intents");let o=new Map;for(let w of e.inputs){if(!w.FundsWithdrawal)continue;let{withdrawFrom:k,typeArg:D,reservation:re}=w.FundsWithdrawal;if(S(k.SenderAllowance?.funder??(k.Sender?e.sender:e.gasData.owner??e.sender))!==S(e.sender))continue;let he=H(D.Balance);o.set(he,(o.get(he)??0n)+BigInt(re.MaxAmountU64))}for(let[w,k]of e.commands.entries()){if(k.$kind!=="$Intent"||k.$Intent.name!==De)continue;let{type:D,balance:re,outputKind:he}=P(ml,k.$Intent.data);if(re===0n){let jt=D==="gas"?ut:D;e.replaceCommand(w,Z.MoveCall({target:(he??"coin")==="balance"?"0x2::balance::zero":"0x2::coin::zero",typeArguments:[jt]}));continue}D!=="gas"&&r.add(D),s.set(D,(s.get(D)??0n)+re),i.has(D)||i.set(D,[]),i.get(D).push({balance:re,outputKind:he??"coin"})}if(s.has("gas")&&s.has(ut))throw new Error("Cannot mix SUI CoinWithBalance intents that use the gas coin with ones that do not (useGasCoin: false). Use one or the other.");let a=new Set;for(let w of e.inputs)w.Object?.ImmOrOwnedObject&&a.add(w.Object.ImmOrOwnedObject.objectId),w.UnresolvedObject?.objectId&&a.add(w.UnresolvedObject.objectId);let c=new Map,l=new Map,f=t.client,d=t.assumeSufficientAddressBalances;if(!f&&!d)throw new Error("Client must be provided to build or serialize transactions with CoinWithBalance intents");if(d)for(let[w,k]of s)l.set(w,k);else await Promise.all([...[...r].map(async w=>{let{coins:k,addressBalance:D}=await og({coinType:w,balance:s.get(w),client:f,owner:e.sender,usedIds:a,reserved:o.get(w)??0n});c.set(w,k),l.set(w,D)}),s.has("gas")?await f.core.getBalance({owner:e.sender,coinType:ut}).then(({balance:w})=>{l.set("gas",gl(w.addressBalance,o.get(ut)??0n))}):null]);let p=new Map,h=new Set,v=new Map,E=0;for(;E<e.commands.length;){let w=e.commands[E];if(w.$kind!=="$Intent"||w.$Intent.name!==De){E++;continue}let{type:k,balance:D}=P(ml,w.$Intent.data),re=k==="gas"?ut:k,he=s.get(k),jt=l.get(k)??0n,V=[],se,sn=i.get(k)??[];if(sn.every(Mn=>Mn.outputKind==="balance")&&jt>=he)V.push(Z.MoveCall({target:"0x2::balance::redeem_funds",typeArguments:[re],arguments:[e.addInput("withdrawal",Y.FundsWithdrawal({reservation:{$kind:"MaxAmountU64",MaxAmountU64:String(D)},typeArg:{$kind:"Balance",Balance:re},withdrawFrom:{$kind:"Sender",Sender:!0}}))]})),se={$kind:"NestedResult",NestedResult:[E+V.length-1,0]};else{if(!v.has(k)){let Pn=sn,Bt=[];if(jt>=he)h.add(k),V.push(Z.MoveCall({target:"0x2::coin::redeem_funds",typeArguments:[re],arguments:[e.addInput("withdrawal",Y.FundsWithdrawal({reservation:{$kind:"MaxAmountU64",MaxAmountU64:String(he)},typeArg:{$kind:"Balance",Balance:re},withdrawFrom:{$kind:"Sender",Sender:!0}}))]})),Bt.push({$kind:"Result",Result:E+V.length-1});else if(k==="gas")Bt.push({$kind:"GasCoin",GasCoin:!0});else{let le=c.get(k),lt=le.reduce((an,Cl)=>an+BigInt(Cl.balance),0n),on=he>lt?he-lt:0n;p.set(k,lt+on===he);for(let an of le)Bt.push(e.addInput("object",Y.ObjectRef({objectId:an.objectId,digest:an.digest,version:an.version})));on>0n&&(h.add(k),V.push(Z.MoveCall({target:"0x2::coin::redeem_funds",typeArguments:[re],arguments:[e.addInput("withdrawal",Y.FundsWithdrawal({reservation:{$kind:"MaxAmountU64",MaxAmountU64:String(on)},typeArg:{$kind:"Balance",Balance:re},withdrawFrom:{$kind:"Sender",Sender:!0}}))]})),Bt.push({$kind:"Result",Result:E+V.length-1}))}let Un=Bt[0],ro=Bt.slice(1);for(let le=0;le<ro.length;le+=500)V.push(Z.MergeCoins(Un,ro.slice(le,le+500)));let Al=E+V.length;V.push(Z.SplitCoins(Un,Pn.map(le=>e.addInput("pure",Y.Pure(I.u64().serialize(le.balance))))));let Yr=[];for(let le=0;le<Pn.length;le++){let lt={$kind:"NestedResult",NestedResult:[Al,le]};Pn[le].outputKind==="balance"?(V.push(Z.MoveCall({target:"0x2::coin::into_balance",typeArguments:[re],arguments:[lt]})),Yr.push({$kind:"NestedResult",NestedResult:[E+V.length-1,0]})):Yr.push(lt)}if(k!=="gas"||h.has(k)){let le=Pn.some(on=>on.outputKind==="balance"),lt=h.has(k);le||lt?V.push(Z.MoveCall({target:"0x2::coin::send_funds",typeArguments:[re],arguments:[Un,e.addInput("pure",Y.Pure(I.Address.serialize(e.sender)))]})):p.get(k)&&V.push(Z.MoveCall({target:"0x2::coin::destroy_zero",typeArguments:[re],arguments:[Un]}))}v.set(k,{results:Yr,nextIntent:0})}let Mn=v.get(k);se=Mn.results[Mn.nextIntent++]}e.replaceCommand(E,V,se),E+=V.length}return n()}async function og({coinType:e,balance:t,client:n,owner:r,usedIds:s,reserved:i}){let o=t,a=[],c=n.core.getBalance({owner:r,coinType:e}).then(({balance:p})=>{let h=gl(p.addressBalance,i);return o-=h,{...p,addressBalance:String(h),balance:String(BigInt(p.balance)-i)}}),[l,f]=await Promise.all([d(),c]);if(BigInt(f.balance)<t)throw new Error(`Insufficient balance of ${e} for owner ${r}. Required: ${t}, Available: ${t-o}`);return{coins:l,balance:BigInt(f.coinBalance),addressBalance:BigInt(f.addressBalance),coinBalance:BigInt(f.coinBalance)};async function d(p=null){let{objects:h,hasNextPage:v,cursor:E}=await n.core.listCoins({owner:r,coinType:e,cursor:p});await c;for(let w of h)s.has(w.objectId)||(a.push(w),o-=BigInt(w.balance));return o>0n&&v?d(E):a}}function gl(e,t){let n=BigInt(e)-t;if(n<0n)throw new Error(`Insufficient address balance for existing withdrawals. Required: ${t}, Available: ${e}`);return n}function Dn(e){return ee(Object.entries(e).map(([t,n])=>g({[t]:n})))}var Ve=Dn({GasCoin:O(!0),Input:U(G(),q()),Result:U(G(),q()),NestedResult:On([U(G(),q()),U(G(),q())])}),ag=g({budget:x(te),price:x(te),owner:x(bt),payment:x(A(Ue))}),cg=g({package:de,module:N(),function:N(),typeArguments:A(N()),arguments:A(Ve)}),ug=g({name:N(),inputs:Ct(N(),ee([Ve,A(Ve)])),data:Ct(N(),Pe())}),lg=Dn({MoveCall:cg,TransferObjects:g({objects:A(Ve),address:Ve}),SplitCoins:g({coin:Ve,amounts:A(Ve)}),MergeCoins:g({destination:Ve,sources:A(Ve)}),Publish:g({modules:A(gt),dependencies:A(de)}),MakeMoveVec:g({type:x(N()),elements:A(Ve)}),Upgrade:g({modules:A(gt),dependencies:A(de),package:de,ticket:Ve}),$Intent:ug}),fg=Dn({Object:Dn({ImmOrOwnedObject:Ue,SharedObject:g({objectId:de,initialSharedVersion:te,mutable:et()}),Receiving:Ue}),Pure:g({bytes:gt}),UnresolvedPure:g({value:Pe()}),UnresolvedObject:g({objectId:de,version:z(x(te)),digest:z(x(N())),initialSharedVersion:z(x(te)),mutable:z(x(et()))}),FundsWithdrawal:Si}),dg=Dn({None:O(!0),Epoch:te,ValidDuring:Qt,Validity:Nn}),bl=g({version:O(2),sender:tt(bt),expiration:tt(dg),gasData:ag,inputs:A(fg),commands:A(lg),digest:z(x(N()))});function Tl(e){function t(n){return e(n)}return t.system=n=>{let r=n?.mutable;return t(r!==void 0?Y.SharedObjectRef({objectId:js,initialSharedVersion:1,mutable:r}):{$kind:"UnresolvedObject",UnresolvedObject:{objectId:js,initialSharedVersion:1}})},t.clock=()=>t(Y.SharedObjectRef({objectId:Bo,initialSharedVersion:1,mutable:!1})),t.random=()=>t({$kind:"UnresolvedObject",UnresolvedObject:{objectId:Mo,mutable:!1}}),t.denyList=n=>t({$kind:"UnresolvedObject",UnresolvedObject:{objectId:Po,mutable:n?.mutable}}),t.option=({type:n,value:r})=>s=>s.moveCall({typeArguments:[n],target:`${rr}::option::${r===null?"none":"some"}`,arguments:r===null?[]:[s.object(r)]}),t}function vl(e){function t(n,r){if(typeof n=="string")return e(Lt(n).serialize(r));if(n instanceof Uint8Array||Pt(n))return e(n);throw new Error("tx.pure must be called either a bcs type name, or a serialized bcs value")}return t.u8=n=>e(I.U8.serialize(n)),t.u16=n=>e(I.U16.serialize(n)),t.u32=n=>e(I.U32.serialize(n)),t.u64=n=>e(I.U64.serialize(n)),t.u128=n=>e(I.U128.serialize(n)),t.u256=n=>e(I.U256.serialize(n)),t.bool=n=>e(I.Bool.serialize(n)),t.string=n=>e(I.String.serialize(n)),t.address=n=>e(I.Address.serialize(n)),t.id=t.address,t.vector=(n,r)=>e(I.vector(Lt(n)).serialize(r)),t.option=(n,r)=>e(I.option(Lt(n)).serialize(r)),t}function wl(){return async(e,t,n)=>{let r=Ko(e);if(r.types.length===0&&r.packages.length===0)return n();if(!t.client)throw new Error("Transaction contains MVR names but no client was provided to resolve them. Please pass a client to Transaction#build()");ea(e,await t.client.core.mvr.resolve({types:r.types,packages:r.packages})),await n()}}function Qi(e){if(e.allowance!==void 0&&e.useGasCoin!==void 0)throw new Error("useGasCoin cannot be combined with allowance");let t=e.balance;if(typeof t=="string"&&!/^[0-9]+$/.test(t))throw new Error("Amount must be a non-empty string of decimal digits");if(typeof t=="number"&&!Number.isSafeInteger(t))throw new Error("Amount must be a safe integer; use bigint or a string for larger amounts");return BigInt(t)}function Zi(e,t=1/0){let n={$kind:"Result",get Result(){return typeof e=="function"?e():e}},r=[],s=i=>r[i]??={$kind:"NestedResult",get NestedResult(){return[typeof e=="function"?e():e,i]}};return new Proxy(n,{set(){throw new Error("The transaction result is a proxy, and does not support setting properties directly")},get(i,o){if(o in i)return Reflect.get(i,o);if(o===Symbol.iterator)return function*(){let c=0;for(;c<t;)yield s(c),c++};if(typeof o=="symbol")return;let a=parseInt(o,10);if(!(Number.isNaN(a)||a<0))return s(a)}})}var pg=Symbol.for("@mysten/transaction");function Ki(e){return(e.restrictedMoveCalls??e.client?.core?.restrictedMoveCalls)?.slice()}var eo=class Jr{#n;#t;#r=new Map;#s=[];#o=[];#a=new Set;#i=new Set;#c=new Map;static fromKind(t){let n=new Jr;return n.#e=qe.fromKindBytes(typeof t=="string"?B(t):t),n.#s=n.#e.inputs.slice(),n.#o=n.#e.commands.slice(),n.#a=new Set(n.#o.map((r,s)=>s)),n}static from(t,n={}){let r=new Jr;typeof t=="object"&&"getData"in t?r.#e=qe.restore(t.getData()):typeof t!="string"||!t.startsWith("{")?r.#e=qe.fromBytes(typeof t=="string"?B(t):t):r.#e=qe.restore(JSON.parse(t)),r.#s=r.#e.inputs.slice(),r.#o=r.#e.commands.slice(),r.#a=new Set(r.#o.map((i,o)=>o));let s=new Map([[De,Tt],[Re,Tt],...Object.entries(n.intentResolvers??{})]);if(!r.isPreparedForSerialization({supportedIntents:[...s.keys()]}))throw new Error("Transaction has unresolved intents or async thunks. Provide resolvers for any custom intents via the `intentResolvers` option, or call `prepareForSerialization` before copying.");for(let[i,o]of s)r.addIntentResolver(i,o);return r}addSerializationPlugin(t){this.#n.push(t)}addBuildPlugin(t){this.#t.push(t)}addIntentResolver(t,n){if(this.#r.has(t)&&this.#r.get(t)!==n)throw new Error(`Intent resolver for ${t} already exists`);this.#r.set(t,n)}setSender(t){this.#e.sender=t}setSenderIfNotSet(t){this.#e.sender||(this.#e.sender=t)}setExpiration(t){this.#e.expiration=t?P(Oi,t):null}setGasPrice(t){this.#e.gasData.price=String(t)}setGasBudget(t){this.#e.gasData.budget=String(t)}setGasBudgetIfNotSet(t){this.#e.gasData.budget==null&&(this.#e.gasData.budget=String(t))}setGasOwner(t){this.#e.gasData.owner=t}setGasPayment(t){this.#e.gasData.payment=t.map(n=>P(Ue,n))}#e;getData(){return this.#e.snapshot()}get[pg](){return!0}get pure(){return Object.defineProperty(this,"pure",{enumerable:!1,value:vl(t=>Pt(t)?this.#u("pure",{$kind:"Pure",Pure:{bytes:t.toBase64()}}):this.#u("pure",Sn(Ii,t)?P(Ii,t):t instanceof Uint8Array?Y.Pure(t):{$kind:"UnresolvedPure",UnresolvedPure:{value:t}}))}),this.pure}constructor(){this.object=Tl(t=>{if(typeof t=="function")return this.object(this.add(t));if(typeof t=="object"&&Sn(W,t))return t;let n=Kt(t),r=this.#e.inputs.find(s=>n===Kt(s));return r?.Object?.SharedObject&&typeof t=="object"&&t.Object?.SharedObject&&(r.Object.SharedObject.mutable=r.Object.SharedObject.mutable||t.Object.SharedObject.mutable),r?{$kind:"Input",Input:this.#e.inputs.indexOf(r),type:"object"}:this.#u("object",typeof t=="string"?{$kind:"UnresolvedObject",UnresolvedObject:{objectId:S(t)}}:t)}),this.#e=new qe,this.#t=[],this.#n=[]}get gas(){return{$kind:"GasCoin",GasCoin:!0}}coin(t){let n=Qi(t);return this.add(t.allowance!==void 0?Yi({...t,amount:n,outputKind:"coin"}):hl({...t,balance:n}))}balance(t){let n=Qi(t);return this.add(t.allowance!==void 0?Yi({...t,amount:n,outputKind:"balance"}):yl({...t,balance:n}))}objectRef(...t){return this.object(Y.ObjectRef(...t))}receivingRef(...t){return this.object(Y.ReceivingRef(...t))}sharedObjectRef(...t){return this.object(Y.SharedObjectRef(...t))}#h(){let t=new Jr;return t.#e=this.#e,t.#n=this.#n,t.#t=this.#t,t.#r=this.#r,t.#i=this.#i,t.#a=new Set(this.#a),t.#c=this.#c,this.#s.push(t.#s),this.#o.push(t.#o),t}add(t){if(typeof t=="function"){if(this.#c.has(t))return this.#c.get(t);let n=this.#h(),r=t(n);if(!(r&&typeof r=="object"&&"then"in r))return this.#a=n.#a,this.#c.set(t,r),r;let s=this.#p({$kind:"$Intent",$Intent:{name:"AsyncTransactionThunk",inputs:{},data:{resultIndex:this.#e.commands.length,result:null}}});this.#i.add(Promise.resolve(r).then(o=>{s.$Intent.data.result=o}));let i=Zi(()=>s.$Intent.data.resultIndex);return this.#c.set(t,i),i}else this.#p(t);return Zi(this.#e.commands.length-1)}#p(t){let n=this.#e.commands.length;return this.#o.push(t),this.#a.add(n),this.#e.commands.push(t),this.#e.mapCommandArguments(n,r=>{if(r.$kind==="Result"&&!this.#a.has(r.Result))throw new Error(`Result { Result: ${r.Result} } is not available to use in the current transaction`);if(r.$kind==="NestedResult"&&!this.#a.has(r.NestedResult[0]))throw new Error(`Result { NestedResult: [${r.NestedResult[0]}, ${r.NestedResult[1]}] } is not available to use in the current transaction`);if(r.$kind==="Input"&&r.Input>=this.#e.inputs.length)throw new Error(`Input { Input: ${r.Input} } references an input that does not exist in the current transaction`);return r}),t}#u(t,n){return this.#s.push(n),this.#e.addInput(t,n)}#l(t){return Pt(t)?this.pure(t):this.#f(t)}#f(t){if(typeof t=="function"){let n=this.add(t);return typeof n=="function"?this.#f(n):P(W,n)}return P(W,t)}splitCoins(t,n){let r=Z.SplitCoins(typeof t=="string"?this.object(t):this.#f(t),n.map(s=>typeof s=="number"||typeof s=="bigint"||typeof s=="string"?this.pure.u64(s):this.#l(s)));return this.#p(r),Zi(this.#e.commands.length-1,n.length)}mergeCoins(t,n){return this.add(Z.MergeCoins(this.object(t),n.map(r=>this.object(r))))}publish({modules:t,dependencies:n}){return this.add(Z.Publish({modules:t,dependencies:n}))}upgrade({modules:t,dependencies:n,package:r,ticket:s}){return this.add(Z.Upgrade({modules:t,dependencies:n,package:r,ticket:this.object(s)}))}moveCall({arguments:t,...n}){return this.add(Z.MoveCall({...n,arguments:t?.map(r=>this.#l(r))}))}transferObjects(t,n){return this.add(Z.TransferObjects(t.map(r=>this.object(r)),typeof n=="string"?this.pure.address(n):this.#l(n)))}makeMoveVec({type:t,elements:n}){return this.add(Z.MakeMoveVec({type:t,elements:n.map(r=>this.object(r))}))}withdrawal(t){let n={$kind:"FundsWithdrawal",FundsWithdrawal:{reservation:{$kind:"MaxAmountU64",MaxAmountU64:String(t.amount)},typeArg:{$kind:"Balance",Balance:t.type??"0x2::sui::SUI"},withdrawFrom:t.from==="allowance"?{$kind:"SenderAllowance",SenderAllowance:{funder:S(t.funder),allowance:S(t.allowance)}}:t.from==="sponsor"?{$kind:"Sponsor",Sponsor:!0}:{$kind:"Sender",Sender:!0}}};return this.#u("object",n)}serialize(){return JSON.stringify(Cc(this.#e.snapshot()))}async toJSON(t={}){await this.prepareForSerialization(t);let n=this.isFullyResolved();return JSON.stringify(P(bl,n?{...this.#e.snapshot(),digest:this.#e.getDigest()}:this.#e.snapshot()),(r,s)=>typeof s=="bigint"?s.toString():s,2)}async sign(t){let{signer:n,...r}=t,s=await this.build(r);return n.signTransaction(s)}isPreparedForSerialization(t={}){return!(this.#i.size>0||this.#e.commands.some(n=>n.$Intent&&!t.supportedIntents?.includes(n.$Intent.name)))}isFullyResolved(){return!(!this.isPreparedForSerialization()||!this.#e.sender||Xi(this.#e,{}))}async build(t={}){let n=Ki(t);return await this.#y(t,n),await this.#m(t,n),this.#e.build({onlyTransactionKind:t.onlyTransactionKind})}async getDigest(t={}){let n=Ki(t);return await this.#y(t,n),await this.#m(t,n),this.#e.getDigest()}async#m(t,n){if(!t.onlyTransactionKind&&!this.#e.sender)throw new Error("Missing transaction sender");await this.#d([...this.#t,ll],t),Gs(this.#e,n)}async#d(t,n){try{let r=s=>{if(s>=t.length)return()=>{};let i=t[s];return async()=>{let o=r(s+1),a=!1,c=!1;if(await i(this.#e,n,async()=>{if(a)throw new Error(`next() was call multiple times in TransactionPlugin ${s}`);a=!0,await o(),c=!0}),!a)throw new Error(`next() was not called in TransactionPlugin ${s}`);if(!c)throw new Error(`next() was not awaited in TransactionPlugin ${s}`)}};await r(0)()}finally{this.#s=this.#e.inputs.slice(),this.#o=this.#e.commands.slice(),this.#a=new Set(this.#o.map((r,s)=>s))}}async#g(){for(;this.#i.size>0;){let t=Promise.all(this.#i);this.#i.clear(),this.#i.add(t),await t,this.#i.delete(t)}}#b(){let t=this.#e.commands,n=this.#e.inputs,r=this.#o.flat(1/0),s=this.#s.flat(1/0);if(r.length!==t.length)throw new Error("Unexpected number of commands found in transaction data");if(s.length!==n.length)throw new Error("Unexpected number of inputs found in transaction data");let i=r.filter(a=>a.$Intent?.name!=="AsyncTransactionThunk");this.#e.commands=i,this.#e.inputs=s,this.#o=i,this.#s=s,this.#a=new Set(i.map((a,c)=>c));function o(a){let c=t[a];if(c.$Intent?.name==="AsyncTransactionThunk"){let f=c.$Intent.data.result;if(f==null)throw new Error("AsyncTransactionThunk has not been resolved");return o(f.Result)}let l=i.indexOf(c);if(l===-1)throw new Error("Unable to find original index for command");return l}this.#e.mapArguments(a=>{if(a.$kind==="Input"){let c=s.indexOf(n[a.Input]);if(c===-1)throw new Error("Input has not been resolved");return{...a,Input:c}}else if(a.$kind==="Result"){let c=o(a.Result);return{...a,Result:c}}else if(a.$kind==="NestedResult"){let c=o(a.NestedResult[0]);return{...a,NestedResult:[c,a.NestedResult[1]]}}return a});for(let[a,c]of t.entries())if(c.$Intent?.name==="AsyncTransactionThunk")try{c.$Intent.data.resultIndex=o(a)}catch{}}async prepareForSerialization(t){await this.#y(t,Ki(t))}async#y(t,n){await this.#g(),this.#b();let r=new Set;for(let o of this.#e.commands)o.$Intent&&r.add(o.$Intent.name);let s=[...this.#n],i=new Map;for(let o of r){if(t.supportedIntents?.includes(o))continue;let a=this.#r.get(o);if(!a)throw new Error(`Missing intent resolver for ${o}`);let c=i.get(a)??[];c.push(o),i.set(a,c)}for(let[o,a]of i)s.push((c,l,f)=>o(c,{...l,intentNames:a},f));s.push(wl()),await this.#d(s,t),Gs(this.#e,n)}};var mg=function(e,t,n,r){if(n==="a"&&!r)throw new TypeError("Private accessor was defined without a getter");if(typeof t=="function"?e!==t||!r:!t.has(e))throw new TypeError("Cannot read private member from an object whose class did not declare it");return n==="m"?r:n==="a"?r.call(e):r?r.value:t.get(e)},hg=function(e,t,n,r,s){if(r==="m")throw new TypeError("Private method is not writable");if(r==="a"&&!s)throw new TypeError("Private accessor was defined without a setter");if(typeof t=="function"?e!==t||!s:!t.has(e))throw new TypeError("Cannot write private member to an object whose class did not declare it");return r==="a"?s.call(e,n):s?s.value=n:t.set(e,n),n},qr,xn,Hr=new Set;function yg(e){jn=void 0,Hr.add(e)}function gg(e){jn=void 0,Hr.delete(e)}var nn={};function Sl(){if(xn||(xn=Object.freeze({register:El,get:bg,on:Tg}),typeof window>"u"))return xn;let e=Object.freeze({register:El});try{window.addEventListener("wallet-standard:register-wallet",({detail:t})=>t(e))}catch(t){console.error(`wallet-standard:register-wallet event listener could not be added
`,t)}try{window.dispatchEvent(new to(e))}catch(t){console.error(`wallet-standard:app-ready event could not be dispatched
`,t)}return xn}function El(...e){return e=e.filter(t=>!Hr.has(t)),e.length?(e.forEach(t=>yg(t)),nn.register?.forEach(t=>kl(()=>t(...e))),function(){e.forEach(n=>gg(n)),nn.unregister?.forEach(n=>kl(()=>n(...e)))}):()=>{}}var jn;function bg(){return jn||(jn=[...Hr]),jn}function Tg(e,t){return nn[e]?.push(t)||(nn[e]=[t]),function(){nn[e]=nn[e]?.filter(r=>t!==r)}}function kl(e){try{e()}catch(t){console.error(t)}}var to=class extends Event{get detail(){return mg(this,qr,"f")}get type(){return"wallet-standard:app-ready"}constructor(t){super("wallet-standard:app-ready",{bubbles:!1,cancelable:!1,composed:!1}),qr.set(this,void 0),hg(this,qr,t,"f")}preventDefault(){throw new Error("preventDefault cannot be called")}stopImmediatePropagation(){throw new Error("stopImmediatePropagation cannot be called")}stopPropagation(){throw new Error("stopPropagation cannot be called")}};qr=new WeakMap;var vg="https://graphql.mainnet.sui.io/graphql",Il="sui:mainnet",Ol="sui:signAndExecuteTransaction",xe=e=>document.getElementById(e),Se=JSON.parse(xe("withdraw-data").textContent),Nl=new Hi({url:vg,network:"mainnet"}),rn=null,Bn=null,no=null;function xt(e,t=""){let n=document.createElement("p");n.className=t,n.textContent=e,xe("log").appendChild(n)}var Xr=e=>(e||"").toLowerCase();async function wg(){let t=(await Nl.query({query:"query($a: SuiAddress!) { packageVersions(address: $a, last: 1) { nodes { address version } } }",variables:{a:Se.package}})).data?.packageVersions?.nodes?.[0];if(!t)throw new Error("could not look up the DeepBook package");return t}function Eg(e){let t=new eo;t.setSender(Se.owner);let n=t.moveCall({target:`${e}::balance_manager::generate_proof_as_owner`,arguments:[t.object(Se.bm)]}),r=new Map;for(let o of Se.settled)r.set(o.pool,o);for(let o of r.values())t.moveCall({target:`${e}::pool::withdraw_settled_amounts`,typeArguments:[o.base,o.quote],arguments:[t.object(o.pool),t.object(Se.bm),n]});let i=[...new Set([...Se.settled.map(o=>o.coin),...Se.idle.map(o=>o.coin)])].map(o=>t.moveCall({target:`${e}::balance_manager::withdraw_all`,typeArguments:[o],arguments:[t.object(Se.bm)]}));return t.transferObjects(i,Se.owner),t}async function kg(){xe("connect").disabled=!0;try{let e=Sl().get().filter(r=>r.features[Ol]&&r.chains.some(s=>s===Il));if(!e.length)throw new Error("No Sui wallet found in this browser. Open this page in the browser where Slush is installed.");rn=e.find(r=>/slush/i.test(r.name))||e[0];let t=await rn.features["standard:connect"].connect();if(Bn=(t.accounts?.length?t.accounts:rn.accounts).find(r=>Xr(r.address)===Xr(Se.owner)),!Bn)throw new Error(`${rn.name} is connected, but not with the owner of this DeepBook account (${Se.owner.slice(0,10)}\u2026). Switch to that account in the wallet and connect again.`);xt(`Connected: ${rn.name}, account ${Bn.address.slice(0,10)}\u2026${Bn.address.slice(-6)} (the owner).`,"ok"),await Sg()}catch(e){xt(String(e.message||e),"err"),xe("connect").disabled=!1}}async function Sg(){let e=await wg();xt(`DeepBook package version ${e.version} (${e.address.slice(0,10)}\u2026).`),no=Eg(e.address);let t=await Nl.core.simulateTransaction({transaction:no,include:{balanceChanges:!0,effects:!0}}),n=t.Transaction||t.FailedTransaction||t;if((n.effects?.status?.success??n.status?.success)===!1){xt(`Simulation failed: ${JSON.stringify(n.effects?.status?.error||n.status?.error)}. Nothing was sent.`,"err");return}let s=(n.balanceChanges||[]).filter(o=>Xr(o.address)===Xr(Se.owner)),i=xe("sim-rows");i.innerHTML="";for(let o of s){let a=Se.coins[o.coinType]||[o.coinType.split("::").pop(),0],c=document.createElement("tr"),l=Number(o.amount)/10**a[1];c.innerHTML='<td></td><td class="r"></td>',c.children[0].textContent=a[0]+(o.coinType.endsWith("::sui::SUI")?" (net of the network fee)":""),c.children[1].textContent=(l>0?"+":"")+l.toLocaleString(void 0,{maximumFractionDigits:9}),i.appendChild(c)}xe("sim").hidden=!1,xe("sign").disabled=!1,xt("Simulated on the network: the amounts above are what your wallet would receive. Review them, then sign in your wallet.")}async function Ig(){xe("sign").disabled=!0;try{let e=await rn.features[Ol].signAndExecuteTransaction({transaction:no,account:Bn,chain:Il});xt(`Sent: transaction ${e.digest}. Re-sync the wallet on the Accounts page to book it.`,"ok");let t=document.createElement("a");t.href=`https://suiscan.xyz/mainnet/tx/${e.digest}`,t.textContent="View it on Suiscan",t.target="_blank",t.rel="noopener",xe("log").appendChild(t)}catch(e){xt(`Not sent: ${e.message||e}`,"err"),xe("sign").disabled=!1}}xe("connect").addEventListener("click",kg);xe("sign").addEventListener("click",Ig);
