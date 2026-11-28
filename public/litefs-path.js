export function devicePath(value){
 if(typeof value!=='string'||value.length>700||/[\x00-\x1f]/.test(value))throw Error('Invalid LiteFS path.');
 const parts=value.replaceAll('\\','/').replace(/^L:/i,'').split('/').filter(Boolean);
 if(parts.some(p=>p==='.'||p==='..'||p.length>120||/[<>:"|?*]/.test(p))||parts[0]!=='Home'||parts.length<2)throw Error('Use a valid path inside L:/Home.');return '/'+parts.join('/');
}
