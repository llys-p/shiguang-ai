package cn.shiguang.kitchen;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.web.bind.annotation.*;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import java.io.*;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.stream.MemoryCacheImageInputStream;
import javax.imageio.stream.MemoryCacheImageOutputStream;
import java.text.Normalizer;
import java.time.Duration;
import java.util.*;
import java.util.concurrent.*;
import java.util.regex.Pattern;
import java.util.regex.Matcher;
import java.util.concurrent.Flow;

/** A live Commons image search, not an image-generation or arbitrary URL fetch API.
 * Requests send only a sanitized public dish title, never the ingredients list, user context or prompts.
 * Source matching deliberately prefers no picture to a wrong photo. */
@RestController
@RequestMapping("/api/recipe-images")
public final class RecipeImagesController {
    private static final long HOUR=3_600_000, MAX_CACHE_BYTES=12*1024*1024;
    private static final Pattern NAME=Pattern.compile("^[\\p{IsHan}A-Za-zÀ-ÿ ]{2,36}$"), NUMBER=Pattern.compile("[0-9]"),
        SENSITIVE=Pattern.compile("我|自己|病|医|患者|过敏|禁忌|体重|减脂|增肌|孕|婴|糖尿|癌|血压|肾|血糖|处方|药|地址|电话|手机号|身份|姓名|邮箱|宿舍|学校|私人|用户|配方|官方|同款|复刻|模仿|风味|招牌|茶姬|喜茶|瑞幸|星巴克|康师傅|东方树叶|蜜雪|茶百道|沪上阿姨|品牌|chapter|profile|user|diagnos|patient|diet|weight|health|allerg|pregnan|medical|address|phone|email|official|replica|brand|starbucks|chagee|luckin|heytea|mixue",Pattern.CASE_INSENSITIVE),
        DISH_LIKE=Pattern.compile("炒|煎|蒸|煮|焖|炖|烤|炸|拌|烧|汤|粥|羹|饭|面|粉|豆腐|鸡丁|鸡翅|肉丝|肉球|肉丸|饼|包|蛋糕|曲奇|冰淇淋|奶昔|咖啡|红茶|柠檬水|奶茶|奶酪|布丁|司康|蛋挞|沙拉|米线|水饺|饺子|馄饨|omelette|omelet|tofu|soup|rice|noodle|salad|chicken|cake|muffin|cookie|tea|coffee|pudding|pancake|dumpling|potato|pork|smoothie|lemonade|lassi|bread|chow|stew|curry|fish",Pattern.CASE_INSENSITIVE),
        BAD_IMAGE=Pattern.compile("raw ingredients?|uncooked|before cooking|preparation step|ingredient(s)? only|recipe book|menu board|packaging|packaged|logo|illustration|diagram|rendering|generated image|ai[- ]generated|artificial intelligence|midjourney|stable diffusion|dall.?e|text.to.image|digital art|stock image|食材原料|制作步骤|原材料|插画|示意图|概念图|生成式|人工智能|ai生成|模型生成|包装图|商品包装|生肉",Pattern.CASE_INSENSITIVE),
        NONFOOD=Pattern.compile("brand|logo|factory|plantation|raw |illustration|vector|diagram|menu|packaging|box of|bag of|label|cartoon|drawing|icon|logo|screenshot|artwork|book cover|ingredient list|preparation|uncooked|processing|product label|瓶装|生的|原料|包装|广告|海报",Pattern.CASE_INSENSITIVE);
    private static final Set<String> NEUTRAL=Set.of("水","清水","温水","热水","凉水","食盐","盐","白糖","白砂糖","糖","食用油","油","植物油","生抽","老抽","酱油","蚝油","料酒","香油","小葱","葱","葱花","大蒜","蒜","蒜末","姜","生姜","姜末","胡椒","胡椒粉","黑胡椒","白胡椒","鸡精","味精","淀粉","玉米淀粉","香醋","陈醋","米醋","醋","清酒","食醋","调味盐");
    // Lexicon is dish-name translation and ingredient vocabulary, not a list of URLs or saved pictures.
    private record Dish(String search,List<String> names,Set<String> core,Set<String> extras){}
    private record Query(String title,List<String> ingredients,Dish dish,String key){}
    private record Answer(String status,Map<String,Object> photo,boolean cached){}
    private record Entry(Answer answer,long expiry,byte[] bytes){}
    private record RemoteHit(byte[] jpeg,Map<String,Object> photo){}
    private static Set<String> set(String s){return s.isBlank()?Set.of():new LinkedHashSet<>(Arrays.asList(s.split("\\|")));}
    private static final Map<String,Dish> TERMS=new HashMap<>();
    private static final Map<String,String> ALIASES=new HashMap<>();
    private static final Map<String,List<String>> VOCAB=new HashMap<>();
    static {
        dish("hot and sour shredded potatoes","酸辣土豆丝|酸辣土豆|hot and sour shredded potatoes","土豆","辣椒|青椒|花椒|小米椒|干辣椒","hot and sour shredded potatoes|hot and sour potato shreds|酸辣土豆丝");
        dish("mapo tofu","麻婆豆腐|川味麻婆豆腐|mapo tofu","豆腐|肉末|豆瓣酱","花椒|干辣椒|青蒜|蒜苗|豆豉|辣椒|辣椒粉|高汤","mapo tofu|mapo doufu|麻婆豆腐");
        dish("egg fried rice","蛋炒饭|鸡蛋炒饭|家常蛋炒饭|egg fried rice","鸡蛋|米饭","","egg fried rice|fried rice with egg|蛋炒饭|雞蛋炒飯");
        dish("kung pao chicken","宫保鸡丁|宫爆鸡丁|kung pao chicken","鸡肉|花生","干辣椒|辣椒|花椒|青椒|小米椒|豆瓣酱","kung pao chicken|gongbao jiding|gong bao chicken|宫保鸡丁|宮保雞丁");
        dish("red braised pork belly","红烧肉|红烧五花肉|家常红烧肉|red braised pork belly","五花肉","冰糖|八角|桂皮|香叶|花椒|黄酒","red braised pork belly|red braised pork|red cooked pork belly|hong shao rou|红烧肉|紅燒肉");
        dish("yuxiang shredded pork","鱼香肉丝|yuxiang shredded pork","瘦猪肉|木耳","笋|胡萝卜|青椒|红椒|泡椒|豆瓣酱|辣椒","yuxiang shredded pork|pork shreds with chilli sauce|fish fragrant shredded pork|鱼香肉丝|魚香肉絲");
        dish("soy milk youtiao","油条豆浆早餐|豆浆配油条|豆浆油条|soy milk youtiao","豆浆|油条","","soy milk and youtiao|soy milk with youtiao|soy milk and fried dough|soy milk youtiao|豆浆油条|豆漿油條");
        dish("hot milk tea","奶茶|原味奶茶|milk tea","红茶|牛奶","","milk tea|奶茶");
        dish("tomato and egg stir fry","番茄炒蛋|西红柿炒鸡蛋|西红柿炒蛋|番茄炒鸡蛋","番茄|鸡蛋","","tomato with eggs|tomato and egg stir fry|stir fried tomato with eggs|番茄炒蛋|西红柿炒蛋");
        dish("garlic broccoli","蒜蓉西兰花|蒜香西兰花|garlic broccoli","西兰花|大蒜","","garlic broccoli|broccoli with garlic|蒜蓉西兰花");
        dish("steamed pumpkin","清蒸南瓜|蒸南瓜|steamed pumpkin","南瓜","","steamed pumpkin|清蒸南瓜");
        dish("mango lassi","芒果酸奶昔|mango lassi","芒果|酸奶","牛奶|冰","mango lassi|mango yogurt smoothie|芒果酸奶昔");
        dish("strawberry milk","草莓鲜牛乳|草莓牛奶|strawberry milk","草莓|牛奶","","strawberry milk|草莓牛奶|草莓鲜牛乳");
        dish("banana milkshake","香蕉鲜牛奶|香蕉奶昔|banana milkshake","香蕉|牛奶","冰","banana milkshake|banana milk smoothie|香蕉奶昔");
        dish("lemonade","鲜榨柠檬水|自制柠檬水|鲜柠檬水|柠檬水|lemonade","柠檬","蜂蜜|冰","homemade lemonade|fresh lemonade|lemonade|柠檬水");
        dish("seaweed egg drop soup","紫菜蛋花汤|紫菜鸡蛋汤|seaweed egg drop soup","紫菜|鸡蛋","虾皮","seaweed egg drop soup|seaweed and egg drop soup|紫菜蛋花汤|紫菜蛋花湯");
        dish("lyonnaise potatoes","洋葱炒土豆片|lyonnaise potatoes","洋葱|土豆","黄油|欧芹","lyonnaise potatoes|potato slices with onion|洋葱炒土豆");
        dish("garlic bread","蒜香黄油吐司条|蒜香黄油吐司|garlic toast","吐司|大蒜|黄油","欧芹","garlic bread toast|garlic toast|garlic butter toast");
        dish("hot and sour soup","酸辣汤|hot and sour soup","木耳|豆腐","鸡蛋|笋|猪肉丝|香菇|辣椒|花椒","hot and sour soup|酸辣汤|酸辣湯");
        dish("di san xian","地三鲜|di san xian","茄子|土豆|青椒","","di san xian|地三鲜|地三鮮");
        dish("sweet and sour pork","糖醋里脊|sweet and sour pork","瘦猪肉","","sweet and sour pork|糖醋里脊");
        dish("stir fried pork green pepper","青椒肉丝|青椒炒肉丝","瘦猪肉|青椒","","stir fried pork with green pepper|shredded pork with green pepper|青椒肉丝|青椒肉絲");
        dish("mushroom soup","蘑菇汤|mushroom soup","蘑菇","牛奶|淡奶油|黄油|洋葱","mushroom soup|蘑菇汤");
        dish("chiffon cupcakes","原味戚风纸杯蛋糕|原味戚风杯子蛋糕|chiffon cupcakes","鸡蛋|低筋面粉","牛奶|黄油","chiffon cupcakes|chiffon cupcake|戚风纸杯蛋糕");
        ingredient("土豆","马铃薯|potato|potatoes");ingredient("鸡蛋","全蛋|蛋液|鸡蛋液|egg|eggs");ingredient("米饭","熟米饭|冷米饭|白米饭|剩米饭|隔夜米饭|rice");
        ingredient("番茄","西红柿|tomato|tomatoes");ingredient("鸡肉","鸡胸肉|鸡脯肉|鸡腿肉|chicken|chicken breast");ingredient("豆腐","嫩豆腐|老豆腐|北豆腐|南豆腐|tofu|bean curd");
        ingredient("肉末","猪肉末|牛肉末|猪肉馅|牛肉馅|minced pork|minced beef|ground pork|ground beef|meat");ingredient("豆瓣酱","郫县豆瓣酱|红油豆瓣酱|bean paste|doubanjiang");
        ingredient("五花肉","猪五花|猪五花肉|带皮五花肉|pork belly");ingredient("花生","花生米|熟花生米|炒花生米|peanut|peanuts");ingredient("瘦猪肉","猪里脊|猪里脊肉|猪肉丝|猪瘦肉|pork");
        ingredient("木耳","黑木耳|水发木耳|wood ear|black fungus");ingredient("西兰花","绿花椰菜|broccoli");ingredient("豆浆","无糖豆浆|soy milk|soymilk");ingredient("油条","youtiao|fried dough");
        ingredient("南瓜","pumpkin|squash");ingredient("芒果","mango");ingredient("酸奶","原味酸奶|希腊酸奶|yogurt|yoghurt");ingredient("牛奶","纯牛奶|鲜牛奶|milk");
        ingredient("红茶","红茶茶叶|红茶包|black tea");ingredient("草莓","strawberry|strawberries");ingredient("香蕉","banana");ingredient("柠檬","lemon|lemons");
        ingredient("紫菜","nori|seaweed");ingredient("洋葱","onion|onions");ingredient("吐司","白吐司|吐司片|toast|bread");ingredient("大蒜","蒜|蒜末|garlic");
        ingredient("黄油","无盐黄油|butter");ingredient("低筋面粉","低筋粉|cake flour|flour");ingredient("蘑菇","白蘑菇|口蘑|mushroom|mushrooms");ingredient("香菇","shiitake");
        ingredient("胡萝卜","carrot|carrots");ingredient("白菜","大白菜|napa cabbage|chinese cabbage");ingredient("卷心菜","圆白菜|包菜|cabbage");
        ingredient("黄瓜","cucumber");ingredient("虾仁","虾|shrimp|prawn");ingredient("牛肉","beef");ingredient("鱼","fish");ingredient("西米","sago");ingredient("西柚","葡萄柚|grapefruit");ingredient("椰浆","coconut milk");
        ingredient("红薯","地瓜|番薯|sweet potato");ingredient("小米","millet");ingredient("海带","kelp");ingredient("冬瓜","winter melon");ingredient("金针菇","enoki");ingredient("生菜","lettuce");
        ingredient("茄子","eggplant|aubergine");ingredient("青椒","青尖椒|green pepper|green bell pepper");ingredient("菠菜","spinach");ingredient("玉米","corn");ingredient("莲藕","lotus root");ingredient("绿豆芽","bean sprouts");ingredient("韭菜","chives");ingredient("粉丝","glass noodles");
        ingredient("面条","挂面|noodle|noodles");ingredient("米线","rice noodles");ingredient("花菜","菜花|cauliflower");ingredient("冰","冰块|ice");
    }
    private static void dish(String query,String labels,String core,String extras,String phrases){
        Dish d=new Dish(query,List.of(phrases.split("\\|")),set(core),set(extras));for(String n:labels.split("\\|"))TERMS.put(norm(n),d);
    }
    private static void ingredient(String c,String aliases){List<String> a=new ArrayList<>();a.add(c);a.addAll(Arrays.asList(aliases.split("\\|")));VOCAB.put(c,a);for(String s:a)ALIASES.put(norm(s),c);}
    static String norm(String s){return Normalizer.normalize(s==null?"":s,Normalizer.Form.NFKC).toLowerCase(Locale.ROOT).replaceAll("[^\\p{L}\\p{N}]+"," ").strip().replaceAll("\\s+"," ");}
    private static String plain(String s){return s==null?"":s.replaceAll("(?s)<[^>]{1,1000}>"," ").replace("&nbsp;"," ").replace("&amp;","&").replace("&#39;","'").replace("&quot;","\"").replaceAll("\\s+"," ").strip();}
    private static boolean phrase(String hay,String needle){
        String h=norm(hay),n=norm(needle);if(n.isBlank())return false;
        return n.matches(".*\\p{IsHan}.*")?h.contains(n):(" "+h+" ").contains(" "+n+" ");
    }
    private static String string(JsonNode x){return x.isTextual()?x.asText():"";}
    private static String meta(JsonNode metadata,String field){return plain(metadata.path(field).path("value").asText(""));}
    private static Query parse(JsonNode input){
        if(input==null||!input.isObject())return null;
        String raw=string(input.path("title")).strip();if(raw.length()>36||NUMBER.matcher(raw).find()||!NAME.matcher(raw).matches()||SENSITIVE.matcher(raw).find())return null;
        String title=norm(raw);Dish d=TERMS.get(title);if(d==null&&!DISH_LIKE.matcher(title).find())return null;
        JsonNode items=input.path("ingredients");if(!items.isArray()||items.size()>24)return null;
        SortedSet<String> names=new TreeSet<>();
        for(JsonNode n:items){String s=string(n).strip();if(s.isBlank()||s.length()>25||SENSITIVE.matcher(s).find())return null;String key=norm(s);if(!NEUTRAL.contains(key)||"大蒜".equals(key))names.add(ALIASES.getOrDefault(key,key));}
        if(names.size()>15)return null;
        if(d!=null&&!names.isEmpty()){
            if(!names.containsAll(d.core))return null;
            for(String n:names)if(!d.core.contains(n)&&!d.extras.contains(n)&&!NEUTRAL.contains(n))return null;
        }
        if(d==null&&(names.isEmpty()||names.stream().noneMatch(VOCAB::containsKey)))return null;
        return new Query(raw,List.copyOf(names),d,title+"\n"+String.join("|",names));
    }
    private static final Set<String> LICENSE_HOSTS=Set.of("creativecommons.org","www.creativecommons.org");
    private static final Set<String> MEDIA_HOSTS=Set.of("thumb.wikimedia.org","upload.wikimedia.org");
    private static final String ENDPOINT="https://commons.wikimedia.org/w/api.php";
    private final ObjectMapper mapper;
    private final HttpClient http=HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(4)).followRedirects(HttpClient.Redirect.NEVER).build();
    private final LinkedHashMap<String,Entry> cache=new LinkedHashMap<>(64,0.75f,true);
    private final ConcurrentHashMap<String,CompletableFuture<Answer>> inFlight=new ConcurrentHashMap<>();
    // One active upstream search prevents client bursts from triggering a Wikimedia API ban.
    private final Semaphore upstream=new Semaphore(1,true);
    private long nextQuery=0,coolOffUntil=0;
    private long bytesHeld=0;
    public RecipeImagesController(ObjectMapper mapper){this.mapper=mapper;}
    private static boolean trusted(String s,Set<String> hosts,String prefix){
        try{URI u=URI.create(s);return "https".equals(u.getScheme())&&hosts.contains(u.getHost())&&u.getPort()==-1&&u.getUserInfo()==null&&u.getRawPath().startsWith(prefix)&&u.getRawPath().length()<1500;}catch(Exception e){return false;}
    }
    private static boolean mediaUrl(String s){return trusted(s,MEDIA_HOSTS,"/wikipedia/commons/")&&!s.contains("\\")&&!s.toLowerCase(Locale.ROOT).contains("..");}
    private static boolean licenseUrl(String s,String license) {
        if(!trusted(s,LICENSE_HOSTS,"/"))return false;
        if(license.matches("CC BY(?:-SA)? [1-4]\\.0"))return s.matches("https://(?:www\\.)?creativecommons\\.org/licenses/(?:by|by-sa)/[1-4]\\.0/?");
        return license.matches("CC0(?: 1\\.0)?")&&s.matches("https://(?:www\\.)?creativecommons\\.org/publicdomain/zero/1\\.0/?");
    }
    private static boolean sourceUrl(String s){return trusted(s,Set.of("commons.wikimedia.org"),"/wiki/File:");}
    // Match canonical culinary names in filename and metadata. Do not trust broad relevance,
    // arbitrary image URL, an image's title alone for an unknown dish, or "brand style" search.
    private static boolean relevant(Query q,String filename,String description,String categories,String credit){
        String lower=filename.toLowerCase(Locale.ROOT);
        if(!(lower.endsWith(".jpg")||lower.endsWith(".jpeg")||lower.endsWith(".png")||lower.endsWith(".webp")))return false;
        String complete=filename+" "+description+" "+categories+" "+credit;
        if(BAD_IMAGE.matcher(complete).find()||NONFOOD.matcher(filename).find())return false;
        if(description.isBlank())return false;
        if(q.dish!=null){
            boolean matches=q.dish.names.stream().anyMatch(n->phrase(filename,n));
            boolean descriptionIsAboutDish=q.dish.names.stream().anyMatch(n->phrase(description,n));
            if(Pattern.compile("ice cream|flavored chips|flavour(ed)? cookies|popsicle|biscuit|pizza|smoothie powder|icecream|奶茶味|雪糕味|薯片味|布丁味|味饼干",Pattern.CASE_INSENSITIVE).matcher(filename).find()&&!phrase(filename,q.title))return false;
            return matches&&descriptionIsAboutDish;
        }
        // New dishes without a translation dictionary entry require the full phrase in both
        // source name and source description, and corroboration of every supplied main ingredient.
        if(!phrase(filename,q.title)||!phrase(description,q.title))return false;
        for(String ing:q.ingredients){
            if(NEUTRAL.contains(ing))continue;
            if(!VOCAB.containsKey(ing)||VOCAB.get(ing).stream().noneMatch(s->phrase(filename+" "+description,s)))return false;
        }
        return true;
    }
    private static Answer fail(String status){return new Answer(status,null,false);}
    private synchronized void evict(){
        long now=System.currentTimeMillis();Iterator<Map.Entry<String,Entry>> it=cache.entrySet().iterator();
        while(it.hasNext()){Entry e=it.next().getValue();if(e.expiry<now){bytesHeld-=e.bytes==null?0:e.bytes.length;it.remove();}}
        it=cache.entrySet().iterator();while(it.hasNext()&&(cache.size()>128||bytesHeld>MAX_CACHE_BYTES)){Entry e=it.next().getValue();bytesHeld-=e.bytes==null?0:e.bytes.length;it.remove();}
    }
    private synchronized Answer lookup(String k){
        evict();Entry e=cache.get(k);return e==null?null:new Answer(e.answer.status,e.answer.photo,true);
    }
    private synchronized void save(String k,Answer a,byte[] bytes,long duration) {
        Entry prev=cache.put(k,new Entry(a,System.currentTimeMillis()+duration,bytes));if(prev!=null&&prev.bytes!=null)bytesHeld-=prev.bytes.length;
        bytesHeld+=bytes==null?0:bytes.length;evict();
    }
    @PostMapping("/search")
    public Map<String,Object> find(@RequestBody JsonNode input) {
        Query q=parse(input);
        if(q==null)return out(fail("unsupported"));
        Answer local=lookup(q.key);if(local!=null)return out(local);
        CompletableFuture<Answer> mine=new CompletableFuture<>(),existing=inFlight.putIfAbsent(q.key,mine);
        if(existing!=null){try{Answer a=existing.get(11,TimeUnit.SECONDS);return out(new Answer(a.status,a.photo,true));}catch(Exception e){return out(fail("busy"));}}
        if(!upstream.tryAcquire()){inFlight.remove(q.key,mine);mine.complete(fail("busy"));return out(fail("busy"));}
        Answer result=fail("unavailable");
        try {
            long now=System.currentTimeMillis();
            if(now<coolOffUntil||now<nextQuery){result=fail("busy");return out(result);}
            nextQuery=now+1800;
            RemoteHit hit=live(q);
            if(hit==null){result=fail("not_found");save(q.key,result,null,30*60_000L);}
            else {result=new Answer("found",hit.photo,false);save(q.key,result,hit.jpeg,6*HOUR);}
            return out(result);
        }catch(RateLimit e){coolOffUntil=System.currentTimeMillis()+5*60_000;result=fail("unavailable");save(q.key,result,null,60_000);return out(result);}
        catch(Exception e){result=fail("unavailable");save(q.key,result,null,60_000);return out(result);}
        finally{mine.complete(result);inFlight.remove(q.key,mine);upstream.release();}
    }
    private static Map<String,Object> out(Answer a){Map<String,Object> m=new LinkedHashMap<>();m.put("status",a.status);m.put("photo",a.photo);m.put("cached",a.cached);return m;}
    private static final class RateLimit extends IOException {}
    private RemoteHit live(Query q)throws Exception{
        String name=q.dish!=null?q.dish.search:q.title;
        String query="intitle:\""+name+"\"";
        String address=ENDPOINT+"?action=query&generator=search&gsrnamespace=6&gsrlimit=12&gsrsearch="+URLEncoder.encode(query,StandardCharsets.UTF_8)+"&prop=imageinfo&iiprop=url%7Cextmetadata&iiurlwidth=330&iiextmetadatafilter=Artist%7CImageDescription%7CLicenseShortName%7CLicenseUrl%7CCredit%7CRestrictions%7CCategories&format=json&formatversion=2";
        JsonNode data=mapper.readTree(get(address,800_000,6_000));
        if(data.has("error")){String code=data.path("error").path("code").asText("");if(code.contains("rate")||code.contains("maxlag"))throw new RateLimit();throw new IOException("provider error");}
        for(JsonNode page:data.path("query").path("pages")){
            JsonNode info=page.path("imageinfo").path(0),m=info.path("extmetadata");
            String title=page.path("title").asText(""),author=meta(m,"Artist"),license=meta(m,"LicenseShortName"),lic=meta(m,"LicenseUrl"),
                    src=info.path("thumburl").asText(""),source=info.path("descriptionurl").asText("");
            if(lic.startsWith("http://creativecommons.org/"))lic="https://"+lic.substring(7);
            if(!licenseUrl(lic,license)||!sourceUrl(source)||!mediaUrl(src)||author.isBlank()||author.length()>180||!meta(m,"Restrictions").isBlank()
               ||!relevant(q,title,meta(m,"ImageDescription"),meta(m,"Categories"),meta(m,"Credit")))continue;
            byte[] jpeg=jpeg(get(src,950_000,5_000));
            if(jpeg.length>160_000)continue;
            String hash=HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(jpeg));
            Map<String,Object> photo=Map.of("kind","licensed","src","/api/recipe-images/content/"+hash+".jpg","title",q.title,
                "originalTitle",title.replaceFirst("^File:","").replace('_',' '),"author",author,"license",license,"licenseUrl",lic,"source",source,
                "changes","等比缩放与 JPEG 压缩；照片沿用原许可；同款参考实拍");
            return new RemoteHit(jpeg, photo);
        }
        return null;
    }
    // Abort on the first oversized chunk; no general proxy, redirects, credentials or URL supplied by a client.
    private byte[] get(String address,int cap,int ms)throws Exception {
        HttpRequest req=HttpRequest.newBuilder(URI.create(address)).timeout(Duration.ofMillis(ms)).header("User-Agent","ShiguangAI-CookingStudy/1.0 (public-photo-license-lookup)").header("Accept","*/*").GET().build();
        CompletableFuture<HttpResponse<byte[]>> future=http.sendAsync(req,info->new LimitedBody(cap));
        HttpResponse<byte[]> response;
        try{response=future.get(ms,TimeUnit.MILLISECONDS);}catch(Exception e){future.cancel(true);throw e;}
        if(response.statusCode()==429||response.statusCode()==503)throw new RateLimit();
        if(response.statusCode()!=200)throw new IOException("upstream not available");
        return response.body();
    }
    private static final class LimitedBody implements HttpResponse.BodySubscriber<byte[]>{
        private final int cap;private final ByteArrayOutputStream bytes=new ByteArrayOutputStream();private final CompletableFuture<byte[]> future=new CompletableFuture<>();
        private Flow.Subscription sub;
        LimitedBody(int cap){this.cap=cap;}
        public CompletionStage<byte[]> getBody(){return future;}
        public void onSubscribe(Flow.Subscription s){sub=s;s.request(1);}
        public void onNext(List<java.nio.ByteBuffer> bufs){try{for(var b:bufs){int n=b.remaining();if(n>cap-bytes.size())throw new IOException("response too large");byte[] chunk=new byte[n];b.get(chunk);bytes.write(chunk);}sub.request(1);}catch(Exception e){sub.cancel();future.completeExceptionally(e);}}
        public void onError(Throwable e){future.completeExceptionally(e);}
        public void onComplete(){future.complete(bytes.toByteArray());}
    }
    private static byte[] jpeg(byte[] raw)throws IOException{
        try(var input=new MemoryCacheImageInputStream(new ByteArrayInputStream(raw))){
            Iterator<ImageReader> readers=ImageIO.getImageReaders(input);if(!readers.hasNext())throw new IOException("unrecognized image");
            ImageReader reader=readers.next();try{
                String name=reader.getFormatName().toLowerCase(Locale.ROOT);if(!Set.of("jpeg","jpg","png").contains(name))throw new IOException("not a photographic JPEG/PNG");
                reader.setInput(input,true,true);int ow=reader.getWidth(0),oh=reader.getHeight(0);
                if(ow<80||oh<80||ow>1800||oh>1800||(long)ow*oh>1_800_000)throw new IOException("out of bounds image");
                BufferedImage im=reader.read(0);int w=Math.min(500,ow),h=Math.max(1,oh*w/ow);
                if(h>500){w=Math.max(1,w*500/h);h=500;}
                var out=new BufferedImage(w,h,BufferedImage.TYPE_INT_RGB);Graphics2D g=out.createGraphics();g.setColor(java.awt.Color.WHITE);g.fillRect(0,0,w,h);g.setRenderingHint(RenderingHints.KEY_INTERPOLATION,RenderingHints.VALUE_INTERPOLATION_BICUBIC);g.drawImage(im,0,0,w,h,null);g.dispose();
                ByteArrayOutputStream b=new ByteArrayOutputStream();try(var stream=new MemoryCacheImageOutputStream(b)){var writers=ImageIO.getImageWritersByFormatName("jpg");var writer=writers.next();try{writer.setOutput(stream);writer.write(out);stream.flush();}finally{writer.dispose();}}return b.toByteArray();
            }finally{reader.dispose();}
        }
    }
    @GetMapping("/content/{key}.jpg")
    public ResponseEntity<byte[]> content(@PathVariable String key){
        if(!key.matches("[a-f0-9]{64}"))return ResponseEntity.notFound().build();
        synchronized(this){evict();for(Entry e:cache.values()){if(e.bytes!=null&&e.answer.photo!=null&&("/api/recipe-images/content/"+key+".jpg").equals(e.answer.photo.get("src")))return ResponseEntity.ok().contentType(MediaType.IMAGE_JPEG).header("Cache-Control","public, max-age=21600").header("X-Content-Type-Options","nosniff").body(e.bytes);}}
        return ResponseEntity.notFound().build();
    }
}
