import { open } from 'node:fs/promises';

// Read metadata only; unknown or damaged tags leave filename playback intact.
export async function musicMetadata(file) {
  const handle = await open(file, 'r');
  try {
    const { size } = await handle.stat();
    const result = {};
    const read = async (offset, length) => {
      const buffer = Buffer.alloc(length);
      const { bytesRead } = await handle.read(buffer, 0, length, offset);
      return buffer.subarray(0, bytesRead);
    };
    const header = await read(0, 10);
    if (header.toString('ascii', 0, 3) === 'ID3') {
      const sync = b => ((b[0]&127)<<21)|((b[1]&127)<<14)|((b[2]&127)<<7)|(b[3]&127);
      const version = header[3];
      const length = Math.min(sync(header.subarray(6,10)), 4*1024*1024, size-10);
      if (![3,4].includes(version) || (header[5] & 0xc0)) return result;
      const data = await read(10, length);
      const names = { TIT2:'title',TPE1:'artist',TALB:'album',TDRC:'year',TYER:'year',TRCK:'track',TCON:'genre' };
      for (let pos=0;pos+10<=data.length;) {
        const id=data.toString('ascii',pos,pos+4);
        const count=version===4?sync(data.subarray(pos+4,pos+8)):data.readUInt32BE(pos+4);
        if (!count || pos+10+count>data.length) break;
        const value=data.subarray(pos+10,pos+10+count);
        if (names[id] && !(data[pos+9])) {
          const encoding=value[0]; let text=value.subarray(1);
          if (encoding===1 || encoding===2) {
            if (text[0]===0xfe&&text[1]===0xff || encoding===2) { text=Buffer.from(text);text=text.subarray(0,text.length-text.length%2);text.swap16(); }
            result[names[id]]=text.toString('utf16le').replace(/^\uFEFF/,'').replace(/\0/g,'').trim();
          } else result[names[id]]=text.toString(encoding===3?'utf8':'latin1').replace(/\0/g,'').trim();
        }
        pos+=10+count;
      }
    } else {
      // MP4/M4A atoms can place moov after the audio; seek past audio without loading it.
      const containers=new Set(['moov','udta','meta','ilst']);
      const names={'©nam':'title','©ART':'artist',aART:'artist','©alb':'album','©day':'year','©gen':'genre',trkn:'track'};
      async function atoms(start,end,depth=0,parent='') {
        if(depth>8)return;
        for(let pos=start;pos+8<=end;) {
          const head=await read(pos,16);if(head.length<8)break;
          let length=head.readUInt32BE(0),skip=8;
          const type=head.toString('latin1',4,8);
          if(length===1){if(head.length<16)break;length=Number(head.readBigUInt64BE(8));skip=16;}
          if(length===0)length=end-pos;
          if(!Number.isSafeInteger(length)||length<skip||pos+length>end)break;
          if(containers.has(type))await atoms(pos+skip+(type==='meta'?4:0),pos+length,depth+1,type);
          else if(parent==='ilst'&&names[type]) {
            const body=await read(pos+skip,Math.min(length-skip,65536));
            for(let p=0;p+16<=body.length;) {
              const n=body.readUInt32BE(p);if(n<16||p+n>body.length)break;
              if(body.toString('ascii',p+4,p+8)==='data') {
                const value=body.subarray(p+16,p+n);
                result[names[type]]=type==='trkn'?(value.length>=4?String(value.readUInt16BE(2)):''):value.toString('utf8').replace(/\0/g,'').trim();
              }
              p+=n;
            }
          }
          pos+=length;
        }
      }
      await atoms(0,size);
    }
    return result;
  } catch { return {}; }
  finally { await handle.close(); }
}
