import { getSupabase } from './supabase.js';
export async function getSession() {
  const supabase=getSupabase(); if(!supabase) return null;
  const {data,error}=await supabase.auth.getSession(); if(error) throw error;
  return data.session;
}
export async function signIn(email,password) {
  const {data,error}=await getSupabase().auth.signInWithPassword({email,password});
  if(error) throw error; return data;
}
export async function signOut() {
  const {error}=await getSupabase().auth.signOut(); if(error) throw error;
}
export async function sendPasswordReset(email,redirectTo=location.href) {
  const {error}=await getSupabase().auth.resetPasswordForEmail(email,{redirectTo}); if(error) throw error;
}
export function onAuthChange(callback) {
  const {data}=getSupabase().auth.onAuthStateChange((event,session)=>callback(event,session));
  return ()=>data.subscription.unsubscribe();
}
