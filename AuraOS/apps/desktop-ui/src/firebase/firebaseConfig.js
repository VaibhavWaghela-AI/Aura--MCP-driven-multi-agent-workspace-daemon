import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, GithubAuthProvider } from 'firebase/auth';
import { getAnalytics } from "firebase/analytics";

const firebaseConfig = {
  apiKey: "AIzaSyDskh_KoVD5ZfQO6qDOY_c2VQQ_pWYPjFU",
  authDomain: "auraos-449a3.firebaseapp.com",
  projectId: "auraos-449a3",
  storageBucket: "auraos-449a3.firebasestorage.app",
  messagingSenderId: "378873203339",
  appId: "1:378873203339:web:002e74a400bd6014fde28e",
  measurementId: "G-7RPBTEP46G"
};

const app = initializeApp(firebaseConfig);
export const analytics = getAnalytics(app);
export const auth = getAuth(app);

export const googleProvider = new GoogleAuthProvider();
export const githubProvider = new GithubAuthProvider();
