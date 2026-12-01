'use strict';
(async()=>{try{if(window.parent===window||!parent.MarcR6)throw Error('Abre esta sección desde MARC principal.');const desired=new URLSearchParams(location.search).get('page');page=Object.hasOwn(names,desired)?desired:'control';if(page==='admin')adminTab='r6';await read();}catch(e){note(e.message||String(e),true);}})();
