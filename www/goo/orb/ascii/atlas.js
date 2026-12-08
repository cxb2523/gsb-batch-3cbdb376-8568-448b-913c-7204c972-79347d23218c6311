// Structural cells tile exactly; system fallback fonts give block glyphs mismatched bearings.
export function drawGlyph(pen,char,x,width,height){
    pen.save();pen.beginPath();pen.rect(x,0,width,height);pen.clip()
    const quadrants={'█':15,'▀':3,'▄':12,'▚':9,'▐':10}
    if(char in quadrants){
        for(let q=0;q<4;q++)if(quadrants[char]&(1<<q))pen.fillRect(x+(q%2)*width/2,Math.floor(q/2)*height/2,width/2,height/2)
    }else if('░▒▓'.includes(char)){
        const threshold={'░':4,'▒':8,'▓':12}[char],pattern=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5]
        for(let y=0;y<8;y++)for(let column=0;column<4;column++)if(pattern[(y%4)*4+column]<threshold)pen.fillRect(x+column*width/4,y*height/8,width/4,height/8)
     }else if('◢◣◤◥'.includes(char)){
        const corners={'◢':[[1,0],[1,1],[0,1]],'◣':[[0,0],[1,1],[0,1]],'◤':[[0,0],[1,0],[0,1]],'◥':[[0,0],[1,0],[1,1]]}
        pen.beginPath();for(const [cx,cy] of corners[char])pen.lineTo(x+cx*width,cy*height);pen.closePath();pen.fill()
    }else if('╱╲╳┼'.includes(char)){
        pen.strokeStyle=pen.fillStyle;pen.lineWidth=Math.max(1,height/12);pen.beginPath()
        if(char==='╱'||char==='╳'){pen.moveTo(x,height);pen.lineTo(x+width,0)}
        if(char==='╲'||char==='╳'){pen.moveTo(x,0);pen.lineTo(x+width,height)}
        if(char==='┼'){pen.moveTo(x,height/2);pen.lineTo(x+width,height/2);pen.moveTo(x+width/2,0);pen.lineTo(x+width/2,height)}
        pen.stroke()
    }else if(char==='─'||char==='═'){
        const stroke=Math.max(1,height/12)
        if(char==='─')pen.fillRect(x,(height-stroke)/2,width,stroke)
        else for(const y of [0.4,0.6])pen.fillRect(x,height*y-stroke/2,width,stroke)
    }else pen.fillText(char,x+width/2,height/2,width)
    pen.restore()
}
