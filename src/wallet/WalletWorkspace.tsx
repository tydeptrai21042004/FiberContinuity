import {useEffect,useRef} from 'react';
import {mountWallet,type WalletOptions} from './workspace';
import './wallet.css';
export default function WalletWorkspace(props:WalletOptions){const root=useRef<HTMLDivElement>(null);const initial=useRef(location.hash.startsWith("#fc-sync=")?location.hash:undefined);const latest=useRef(props);latest.current=props;useEffect(()=>{if(!root.current)return;return mountWallet(root.current,{defaultAddress:latest.current.defaultAddress,initialInvitation:initial.current,onCompanionChange:active=>latest.current.onCompanionChange?.(active),getNode:()=>latest.current.getNode(),navigate:view=>latest.current.navigate(view)});},[]);return <div ref={root}/>;}
