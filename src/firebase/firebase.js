import { initializeApp } from 'firebase/app'
import { getFirestore } from 'firebase/firestore'

const firebaseConfig = {
  apiKey: 'AIzaSyCgmzNjBMJij5k6Vdh3BoEuDqin56uXNDs',
  authDomain: 'scanlink-a4de1.firebaseapp.com',
  projectId: 'scanlink-a4de1',
  storageBucket: 'scanlink-a4de1.firebasestorage.app',
  messagingSenderId: '775902693082',
  appId: '1:775902693082:web:cfc2a0836a76ecdedec7e3',
  measurementId: 'G-DQN9LGZQKH',
}

const app = initializeApp(firebaseConfig)
export const db = getFirestore(app)
export { firebaseConfig }
export default app
