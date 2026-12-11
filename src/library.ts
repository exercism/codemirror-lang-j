import { PartOfSpeech } from "./words";

// The names that J's standard library defines in the `z` locale, which every
// locale can see. The lists come from `system/main/stdlib.ijs` and `regex.ijs`
// in J 9.8. J itself sets `ARGV` when it starts.

const names: { [P in PartOfSpeech]: string } = {
  N: `adverb AndroidLibPath ARGV BINPATH conjunction CR CRLF dbhelp Debug DEL dyad EAV EMPTY FF FHS IF64
    IFBE IFIOS IFJA IFJHS IFJNET IFQT IFRASPI IFUNIX IFWA64 IFWIN IFWINCE IFWINE IFWOW64 JB01 JBOXED JCHAR
    JCHAR2 JCHAR4 JCMPX JFL JINT JLIB JPTR JSB JSIZES JSTR JSTR2 JSTR4 JTYPES JVERSION LF LF2 LIBFILE
    libjqt monad noun RUNJSCRIPT SZI TAB UNAME UNXLIB verb`,
  V: `abspath AND anddf android_getdisplaymetrics andunzip apply assert bind boxopen boxxopen break bx
    calendar cd cdcb cder cderx cdf charsub chopstring clear coclass cocreate cocurrent codestroy
    coerase cofind cofindv cofullname coinfo coinsert compare coname conames conew conl conouns conounsx
    copath copathnl copathnlx coreset costate cut cutLF cutopen cutpara datatype dbctx dbcut dberm dberr
    dbg dbinto dbjmp dblocals dblxq dblxs dbnxt dbout dbover dbq dbr dbret dbrr dbrrx dbrun dbs dbsig
    dbsq dbss dbst dbstack dbstk dbstop dbstopme dbstopnext dbstops dbtrace dbview deb debc delstring
    detab dfh dir dircompare dircompares dirfind dirpath dirss dirssrplc dirtree dirused dlb dltb dltbs
    do dquote dquotex drop dropafter dropto dtb dtbs echo empty Endian endian erase evtloop exit expand
    f2utf8 fappend fappends fboxname fc fcompare fcompares fcopynew fdir ferase fetch fexist fexists
    fgets file2url fixdotdot fliprgb fmakex foldpara foldtext fpathcreate fpathname fputs fread
    freadblock freadr freads frename freplace fsize fss fssrplc fstamp fstringreplace ftype fview fwrite
    fwritenew fwrites getalpha getargs getdate getenv getqtbin hfd hostpathsep ic IFDEF install iospath
    isatty isotimestamp isutf16 isutf8 jcwdpath joinstring jpath jpathsep jsystemdefs launch list ljust
    load loadd mema memf memhad memr memw nameclass namelist names nc nl Note OR pick quote require
    rjust rplc rplci rxall rxcomp rxcut rxE rxeq rxerror rxfirst rxfree rxfrom rxhandles rxin rxindex
    rxinfo rxmatch rxmatches rxrplc rxutf8 script scriptd scripts setalpha setbreak shell show sign
    sminfo smoutput sort split splitnostring splitstring ss stderr stdin stdout stringreplace
    stringreplacei symdad symdat symset take takeafter taketo timespacex timestamp timex tmoutput toCRLF
    todate todayno toHOST toJ tolist tolower topara toupper tsdiff tsrep tstamp type ucp ucpcount
    undquote unxlib usleep utf8 uucp valdate wcsize weekday weeknumber weeksinyear winpathsep xedit XOR`,
  A: `define each every fapplylines inv inverse items leaf rows rxapply rxmerge table`,
  C: `cuts def on`,
};

/// The standard library's names, with their parts of speech.
export const library = new Map<string, PartOfSpeech>();
for (const pos of Object.keys(names) as PartOfSpeech[])
  for (const name of names[pos].split(/\s+/)) library.set(name, pos);
