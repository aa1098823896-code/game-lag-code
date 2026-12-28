/* 第一版。C99 / C++ 单头文件，无分配、不联网。输入为已筛选的事件，返回 ASCII 字符数，失败返回 0。
 * 只做编码。调用方须先完成采样与选择。输出需提供至少 36 字节，包含终止零。 */
#ifndef GAME_FRAME_CODE_F_1
#define GAME_FRAME_CODE_F_1
#include <stdint.h>
#include <stddef.h>
#include <math.h>
typedef enum { FP_BASE=0, FP_HITCH=1, FP_SLOW=2 } FpKind;
typedef struct {
    FpKind kind;
    unsigned scene,action,rate,profile,part;
    double cost, gap, fps, span, share, age;
    unsigned hits;
} FpPoint;
typedef struct {unsigned release_id,os,ram,count; FpPoint p[2];} FpReport;
typedef struct {
    unsigned route_count, preset_count;
    uint16_t routes[32][2];  /* 场景，动作 */
    uint16_t presets[32][4]; /* 场景，动作，画质，目标枚举 */
} FpBook;

typedef struct {uint8_t v[144];unsigned n;} FpBits;
static inline void fp_put(FpBits *b,unsigned v,unsigned n){
    while(n){--n;b->v[b->n++]=(uint8_t)((v>>n)&1u);}
}
static inline unsigned fp_get(const FpBits *b,unsigned start,unsigned width){
    unsigned x=0;
    for(unsigned i=0;i<width;i++)x=x*2+(start+i<b->n?b->v[start+i]:0);
    return x;
}
static inline uint16_t fp_check(const FpBits *b){
    uint16_t crc=0xffff;
    for(unsigned j=0;j<2+(b->n+7)/8;j++){
        unsigned c=(j==0?70:j==1?49:fp_get(b,(j-2)*8,8));
        crc=(uint16_t)(crc^(c<<8));
        for(unsigned k=0;k<8;k++)crc=(uint16_t)((crc<<1)^((crc&0x8000)?0x1021:0));
    }
    return crc;
}
static inline unsigned fp_group(unsigned x,unsigned len,char *out){
    static const char letters[]="BCDFGHJKMNPQRSTVWXYZ";
    static const uint8_t a[6]={5,2,4,6,3,1};
    static const uint8_t b[16]={21,10,18,9,22,13,26,11,19,25,4,5,6,12,20,27};
    const uint8_t *p=len==3?a:b;
    for(unsigned i=0;i<(len==3?6u:16u);i++){
        unsigned mask=p[i],w=1;
        for(unsigned k=0;k<len;k++)w*=((mask>>k)&1)?20u:10u;
        if(x>=w){x-=w;continue;}
        for(unsigned k=0;k<len;k++){
            unsigned alpha=(mask>>k)&1u;
            out[len-1-k]=alpha?letters[x%20]:(char)('0'+x%10);
            x/=alpha?20:10;
        }
        return len;
    }
    return 0;
}
static inline unsigned fp_floor_table(double v,const double *a,unsigned count){
    unsigned k=0;
    while(k+1<count&&a[k+1]<=v+1e-7)k++;
    return k;
}
static inline unsigned fp_gap(double v){
    static const double hi[16]={1000,1250,1500,1750,2000,2500,3000,3500,4000,4500,5000,5500,6000,8000,10000,30000};
    if(v+1e-7>=1000)return 240+fp_floor_table(v,hi,16);
    unsigned n=(unsigned)(v+1e-7);
    if(n<128)return n;
    if(n<256)return 128+(n-128)/2;
    if(n<512)return 192+(n-256)/8;
    return 224+(n-512)/32;
}
static inline unsigned fp_cost(double v){
    static const double hi[4]={256,384,512,1024};
    if(v+1e-7>=256)return 124+fp_floor_table(v,hi,4);
    unsigned n=(unsigned)(v+1e-7);
    if(n<96)return n;
    if(n<128)return 96+(n-96)/2;
    if(n<192)return 112+(n-128)/8;
    return 120+(n-192)/16;
}
static inline unsigned fp_baseline(double fps,double seconds){
    static const double base[64]={0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,32,34,36,38,40,42,44,46,48,50,52,54,56,58,60,64,68,72,75,80,84,90,96,100,105,110,115,120,130,144,165,200,240};
    if(seconds<.99999)return 0;
    unsigned k=fp_floor_table(fps,base,64);
    if(k<63&&fps-base[k]>base[k+1]-fps)k++;
    return k?k:1;
}
static inline int fp_positive(double x){return isfinite(x)&&x>=0;}
static inline int fp_valid(const FpPoint *p){
    if(p->scene>1023||p->rate>15||p->profile>15)return 0;
    if(p->kind==FP_BASE)return fp_positive(p->fps)&&fp_positive(p->span);
    if(p->action>7||p->part>15||(!p->part&&p->cost!=0)||!fp_positive(p->cost))return 0;
    if(p->kind==FP_HITCH)return fp_positive(p->gap)&&p->gap>=1&&p->cost<=p->gap+1&&p->hits>=1&&p->hits<=65535&&fp_positive(p->age);
    return p->kind==FP_SLOW&&p->rate&&fp_positive(p->fps)&&fp_positive(p->span)&&fp_positive(p->share)&&p->share<=100;
}
static inline int fp_match(const FpBook *book,const FpPoint *p,int preset){
    if(!book||p->kind!=FP_HITCH||p->hits!=1||(preset&&p->age>=5))return -1;
    unsigned n=preset?book->preset_count:book->route_count;
    for(unsigned i=0;i<n;i++){
        const uint16_t *r=preset?book->presets[i]:book->routes[i];
        if(r[0]==p->scene&&r[1]==p->action&&(!preset||(r[2]==p->profile&&r[3]==p->rate)))return (int)i;
    }
    return -1;
}
static inline void fp_short(FpBits *b,const FpPoint *p,unsigned idx,unsigned width){
    fp_put(b,idx,width);fp_put(b,p->part,4);fp_put(b,fp_gap(p->gap),8);fp_put(b,fp_cost(p->cost),7);
}
static inline void fp_full(FpBits *b,const FpPoint *p){
    static const double spans[8]={0,.5,1,2,3,5,10,30},ages[8]={0,2,5,10,20,45,90,120},shares[8]={0,10,20,33,50,75,90,100};
    unsigned slow=(unsigned)(p->kind==FP_SLOW);
    fp_put(b,slow,1);fp_put(b,p->scene,10);fp_put(b,p->action,3);fp_put(b,p->rate,4);fp_put(b,p->profile,4);fp_put(b,p->part,4);
    fp_put(b,slow?(p->fps>=255?255u:(unsigned)(p->fps+.5)):fp_gap(p->gap),8);
    fp_put(b,fp_cost(p->cost),7);
    fp_put(b,slow?fp_floor_table(p->span,spans,8):(p->hits<7?p->hits:7),3);
    fp_put(b,slow?fp_floor_table(p->share,shares,8):fp_floor_table(p->age,ages,8),3);
}
static inline unsigned fp_encode(const FpReport *r,const FpBook *book,char *out,size_t capacity){
    if(!r||!out||capacity<36)return 0;
    out[0]='\0';
    if(!r->release_id||r->release_id>32767||r->os>7||r->ram>3||!r->count||r->count>2)return 0;
    if(book&&(book->route_count>32||book->preset_count>32))return 0;
    const FpPoint *p=&r->p[0],*q=r->count==2?&r->p[1]:NULL;
    if(!fp_valid(p)||(q&&(!fp_valid(q)||p->kind==FP_BASE||q->kind==FP_BASE)))return 0;
    int first=fp_match(book,p,1),second=q?fp_match(book,q,1):-1;
    int compact=first>=0&&(!q||(second>=0&&second<16));
    int path=q&&p->profile==q->profile&&p->rate==q->rate?fp_match(book,q,0):-1;
    unsigned type=p->kind==FP_BASE?0:compact?(q?1:0):!q?1:path>=0?2:3;
    FpBits b={{0},0};
    fp_put(&b,type,2);fp_put(&b,r->release_id,15);fp_put(&b,r->os,3);fp_put(&b,r->ram,2);
    if(compact){
        fp_short(&b,p,(unsigned)first,5);
        if(q)fp_short(&b,q,(unsigned)second,4);
        fp_put(&b,1,1);
    }else if(type==0){
        fp_put(&b,p->scene,10);fp_put(&b,p->rate,4);fp_put(&b,p->profile,4);
        fp_put(&b,fp_baseline(p->fps,p->span),6);fp_put(&b,0,1);
    }else{
        fp_full(&b,p);
        if(type==1)fp_put(&b,0,1);
        else if(type==2)fp_short(&b,q,(unsigned)path,5);
        else fp_full(&b,q);
    }
    fp_put(&b,fp_check(&b),16);
    if(b.n!=17+23*(type+2))return 0;
    out[0]='F';out[1]=(char)('1'+type+4*b.v[2]);unsigned pos=2;
    pos+=fp_group(fp_get(&b,3,14),3,out+pos);
    for(unsigned i=17;i<b.n;i+=23){out[pos++]=' ';pos+=fp_group(fp_get(&b,i,23),5,out+pos);}
    out[pos]='\0';return pos;
}
#endif
