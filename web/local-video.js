// Both reference analyzers decode the exact bytes hashed for provenance.
// Never assign a user-provided File or URL to a media element.
const videoTypes=['video/mp4','video/webm','video/ogg','video/quicktime','video/x-m4v'];
export function localVideo(bytes,declaredType){
  const type=videoTypes.find(mime=>mime===declaredType);
  if(!type||!(bytes instanceof ArrayBuffer)||!bytes.byteLength||bytes.byteLength>64000000)return null;
  return new Blob([bytes],{type});
}
