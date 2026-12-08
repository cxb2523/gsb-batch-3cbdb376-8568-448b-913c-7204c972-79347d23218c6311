
export function PreviewFrame({html,title,height}) {
  const frame=useRef(null);
  const [measuredHeight,setHeight]=useState(height);
  const sync=()=>frame.current?.contentWindow?.postMessage({type:'shader-docs-theme',dark:document.documentElement.classList.contains('dark')},'*');
  useEffect(()=>{
    const observer=new MutationObserver(sync);
    const resize=event=>{
      if(event.source===frame.current?.contentWindow&&event.data?.type==='shader-docs-size'&&Number.isFinite(event.data.height))setHeight(Math.max(200,Math.min(3000,Math.ceil(event.data.height))));
    };
    observer.observe(document.documentElement,{attributes:true,attributeFilter:['class']});
    window.addEventListener('message',resize);
    sync();
    return()=>{observer.disconnect();window.removeEventListener('message',resize);};
  },[]);
  return <iframe ref={frame} title={title} onLoad={sync} style={{width:'100%',height:measuredHeight,border:0,borderRadius:16,colorScheme:'inherit'}} srcDoc={html}/>;
}
