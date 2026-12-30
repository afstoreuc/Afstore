/* AF TOP-UPS Google Sign-In — staged until OAuth provider and branding are configured and tested. */
(function(){
 "use strict";
 const PUBLIC_ENABLED=false;
 const TEST_MODE=new URLSearchParams(window.location.search).get('af_google_test')==='1';
 const ENABLED=PUBLIC_ENABLED||TEST_MODE;
 const googleSvg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="20" height="20" aria-hidden="true" focusable="false"><path fill="#4285F4" d="M43.61 24.46c0-1.36-.12-2.66-.35-3.92H24v7.42h11a9.4 9.4 0 0 1-4.08 6.17v5.12h6.61c3.87-3.57 6.08-8.83 6.08-14.79z"/><path fill="#34A853" d="M24 44c5.51 0 10.13-1.83 13.51-4.75l-6.61-5.12c-1.83 1.22-4.17 1.95-6.9 1.95-5.33 0-9.85-3.6-11.47-8.44H5.71v5.28A20.4 20.4 0 0 0 24 44z"/><path fill="#FBBC05" d="M12.53 27.64A12 12 0 0 1 11.9 24c0-1.26.22-2.48.63-3.64v-5.28H5.71A20 20 0 0 0 4 24c0 3.22.77 6.26 2.13 8.92l6.4-5.28z"/><path fill="#EA4335" d="M24 11.92c3.01 0 5.7 1.04 7.83 3.08l5.87-5.87C34.1 5.8 29.51 4 24 4A20.4 20.4 0 0 0 5.71 15.08l6.82 5.28C14.15 15.52 18.67 11.92 24 11.92z"/></svg>';
 function refresh(root,roman){
  if(!root)return;
  const label=root.querySelector('.afGoogleLabel'),divider=root.querySelector('.afGoogleOrText');
  if(label)label.textContent=roman?'Google ke saath jari rakhein':'Continue with Google';
  if(divider)divider.textContent=roman?'YA':'OR';
 }
 function mount(root,client,options){
  if(!root)return;
  root.hidden=true;
  if(!ENABLED)return;
  if(!root.querySelector('button')){
   const b=document.createElement('button');b.type='button';b.className='afGoogleButton';b.innerHTML=googleSvg+'<span class="afGoogleLabel"></span>';
   const divider=document.createElement('div');divider.className='afGoogleOr';divider.innerHTML='<span class="afGoogleOrText"></span>';
   root.replaceChildren(b,divider);
   b.onclick=async()=>{
    if(b.disabled)return;b.disabled=true;
    try{
     if(options.before&&!(await options.before()))return;
     const redirectTo=options.redirect();
     const {error}=await client.auth.signInWithOAuth({provider:'google',options:{redirectTo,scopes:'openid email profile',queryParams:{prompt:'select_account'}}});
     if(error)throw error;
    }catch(e){options.onError(options.roman()?'Google login nahi ho saka. Dobara try karein.':'Google sign-in could not be started. Please try again.');}
    finally{b.disabled=false}
   };
  }
  refresh(root,options.roman());
  root.hidden=false;
 }
 window.AFGoogleAuth=Object.freeze({mount,refresh,enabled:ENABLED});
})();
