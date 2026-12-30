# 一天吃透一个 GitHub 仓库 01｜MarkItDown：报价 480 元，为什么只付 360 元？

假设你拍视频租了两支领夹麦、一盏补光灯。报价单上两行小计都是 240 元，加起来 480 元，账平了。把这个数填进报销单，却多了 120 元。

问题藏在第二页。你可以先打开[这份两页的拍摄报价单](拍摄报价单.pdf)，找找看。

> 这是自制例题，不是真实交易。金额按原件手算。工具对比依据公开文档和源码，没拿这份 PDF 跑过转换，也不排准确率名次。

## 先不看工具，看看钱差在哪儿

第一页是能选中文字的表格：

| 设备 | 数量 | 单价（元） | 小计（元） |
| --- | ---: | ---: | ---: |
| 领夹麦 | 2 | 120 | 240 |
| 补光灯 | 1 | 240 | 240 |

第二页是用整页图片模拟的扫描件。补充约定 **B17** 写着：「领夹麦免收 1 支，按表中单价抵扣。」

所以应付 **480 − 1 × 120 = 360 元**。这里有两个挺刁钻的地方：漏掉第二页，480 看上去完全说得通；看见了减免，却把一行的**小计**当成一支的**单价**，又会算成 240。两行的小计偏偏还一样，光核对加法发现不了问题。

所以挑 PDF 转 Markdown 工具，我会先问两句：**120 是哪件设备的单价？B17 那行字还在吗？** 我不要求转换器替我算钱，但它得把做这道题的依据都留下。

## 微软的 MarkItDown，怎么看出一排数字是张表？

[microsoft/markitdown](https://github.com/microsoft/markitdown/releases/tag/v0.1.10) 能把 PDF、Word、Excel 等文件转成 Markdown。作者在[项目说明](https://raw.githubusercontent.com/microsoft/markitdown/v0.1.10/README.md)里说得很清楚：主要给文本分析工具和大模型读，不以还原原件排版为目标。

最有意思的是[内置 PDF 转换器](https://raw.githubusercontent.com/microsoft/markitdown/v0.1.10/packages/markitdown/src/markitdown/converters/_pdf_converter.py)里一个不起眼的函数：`_extract_form_content_from_words`。它用 pdfplumber 取出词和位置，把上下位置接近的词排成行，再看每一行的词从哪些横向位置起笔。你可以想象拿把尺子，竖着比一比上下几行的数字齐不齐。

这个版本里，函数先从**至少有三组横向起点、又不像正文段落**的行里找列的线索。如果整份文件都没认出表单页，就用 [pdfminer 走普通文本提取](https://raw.githubusercontent.com/microsoft/markitdown/v0.1.10/packages/markitdown/src/markitdown/converter_utils/_pdf.py)。纸上明明画了四个格子，不代表这个分支一定认出了四列；反过来，没画框的报价单也值得一试。这和「只支持三列以上的表格」可不是一个意思。

再翻到第二页：字长在图片里，拿尺子之前得先把字认出来，也就是 OCR。项目确实有 [markitdown-ocr 插件](https://raw.githubusercontent.com/microsoft/markitdown/v0.1.10/README.md)，靠视觉模型识别嵌入图片中的文字。但插件默认关闭；即使启用了这个插件，没传入模型客户端也会跳过 OCR。读到「支持 PDF」就以为内置转换会顺带读完扫描页，漏的可能正是那 120 元。

## 找原话、核单价、读扫描件，分别从哪家试起？

下面三家都能接收 PDF、交出 Markdown。区别在于，**当你怀疑一笔钱不对时，接下来能查什么、要多准备什么。**

| 起点与本期口径 | 它怎么处理 | 我会用在哪儿，先检查什么 |
| --- | --- | --- |
| MarkItDown 0.1.10，内置 PDF 路径 | 取文字和位置，识别表单式排列，输出 Markdown；不算插件或云端增强 | 混着整理文档、搜原话，先看它。遇到图片页，先查 B17，别只看文件有没有生成。 |
| [Docling 2.159.2](https://raw.githubusercontent.com/docling-project/docling/v2.159.2/README.md)，开启 OCR 和表格结构识别 | [文档对象](https://raw.githubusercontent.com/docling-project/docling/v2.159.2/docs/concepts/docling_document.md)单列了表格，可以记录来源；有位置信息时还能保留区域框，可导出 Markdown 和 JSON | 经常要回原件核数字，我会先试它。要准备合适的识字引擎；另存结构化结果，查表格位置和列关系有没有留下。 |
| [MinerU 4.5.7](https://raw.githubusercontent.com/opendatalab/MinerU/mineru-4.5.7-released/docs/zh/usage/tiers.md)，本地 Basic 档 | 小模型处理 OCR、表格和公式，不要求本地视觉语言模型；[可导出 Markdown 和 JSON](https://raw.githubusercontent.com/opendatalab/MinerU/mineru-4.5.7-released/docs/zh/usage/sdk_api.md) | 经常收扫描单、想先用小模型，就从这一档试起。小模型仍要准备；Standard 还引入视觉语言模型，不能把两档的条件混着说。 |

如果只整理这一张报价单，我会直接翻两页，手工记下「第 1 页单价 120；第 2 页 B17 免一支」。等同类单子反复出现，才值得比较哪种转换流程更省复核工作。

还有个容易被忽略的区别：要是表格在 JSON 里清清楚楚，导出的 Markdown 却把列打散了，**解析这一步可能留住了关系，但只收到 Markdown 的同事还是没法对账。** 选工具前，不妨先问一句：你最后会把哪个文件交出去？

下次转文件，挑一个只有结合表头才有意义的数字，再挑一句只在图片里出现的话。转换后，合上原件，让另一个人只凭结果找给你看。两处都交代得明白，比预览页排得整齐更有用。

*版本核对：2026-12-30，按文中三个发布标签查阅；推荐顺序是针对任务的判断，不是同配置实测。*

---

## 竖屏短视频｜约 80 秒，口播可逐行连读

封面：**报价 480，到底付多少？**　小字：MarkItDown 拆解 · 自制例题，非跑分

| 时间 | 口播 | 镜头与屏幕字 |
| --- | --- | --- |
| 00–08 秒 | 两笔两百四，合计四百八。只看第一页，你可能多付一百二。 | 只露第 1 页，依次圈出两个 240 和 480。角标「自制样本」。 |
| 08–19 秒 | 翻一页。看这条 B 十七，领夹麦免一支。两支才两百四，所以该减的是一百二，实付三百六。 | 翻到第 2 页框出 B17；切回第 1 页圈单价。叠字「手算：480 − 120 = 360」。 |
| 19–30 秒 | 今天拆微软的 MarkItDown。我查的是文档和源码，没跑横评。把这份文件转成文字，最怕丢两样东西。 | 展示项目名和版本；切报价单双页。字卡「表里谁是谁？图片里的字呢？」 |
| 30–44 秒 | 第一，单价别串列。它的内置转换器会看每个词放在哪儿。就像拿尺子往下一比，找哪些字对齐，猜这里是不是一张表。 | 源码定位 `x_groups`，再在原表上画两条竖线。标「原理示意」，不用假输出。 |
| 44–56 秒 | 第二，别漏了图片里的减免。这里要先识字。它有识字插件，可默认没开。看到支持 PDF，不代表就能读到这行。 | 放大第 2 页，再切项目说明的 Plugins 小节。「可选插件 ≠ 默认开启」。 |
| 56–70 秒 | 整理能复制的文档，我会先看它。要回原件核表格，看看 Docling 的结构化结果。扫描件多，也可以先试 MinerU 的小模型档。 | 三个项目名依次出现，配「搜正文 / 回查表格 / 扫描件」。角标「选型建议，效果待测」。 |
| 70–80 秒 | 最后合上原件，只看转出来的文字。能说清一百二是谁的单价，还能找到减免原话吗？ | 结尾两行「120 是单价还是小计？」「B17 原话在哪？」停一拍。 |

## 社媒图文｜五张图就能讲清

1. **480 元的单子，付多少？** 裁第 1 页，两行小计都高亮，保留「自制例题」角标。
2. **别急着付款。** 放第 2 页 B17 原句，画两支麦克风，圈出免收的那一支。图下注「这一页是图片」。
3. **免一支，不是免一整行。** 回到第 1 页，框「数量 2、单价 120、小计 240」。下方「原件手算：480 − 120 = 360」。
4. **MarkItDown 的两道关。** 左边在表上画竖线「按词的位置找列」；右边放图片页「OCR 插件默认关闭」。底注「0.1.10 文档与源码，非实测」。
5. **交文件前，合上原件。** 大字「120 是什么价？B17 原话呢？」小字「想回查结构可看 Docling；想用小模型读扫描件可看 MinerU Basic。先验自己的样本。」

**配文**

今天看微软的 MarkItDown，给自己出了道报销题。两行小计都没错，可漏看一页，就会多付 120 元。以后挑 PDF 转 Markdown 工具，我会拿一格容易串列的数字、一句只在图片里的约定做检查。原件手算应付 360，不是软件算的；这期读官方资料，没有跑三家横评。你转过的文档里，最怕丢的是表头、脚注，还是盖章那一页？

附在评论或图文末尾：[自制原件](拍摄报价单.pdf) · [MarkItDown 0.1.10](https://github.com/microsoft/markitdown/releases/tag/v0.1.10) · [Docling 2.159.2](https://github.com/docling-project/docling/releases/tag/v2.159.2) · [MinerU 4.5.7](https://github.com/opendatalab/MinerU/releases/tag/mineru-4.5.7-released)。发布到不支持相对链接的平台时，把原件作为附件或直接放两页图。

---

## 留给博主的核查底稿｜不必随正文发布

**备用标题：** 微软的 MarkItDown 怎么认表格？用一张报价单看懂 PDF 转换的两道关

### 今天能拍什么，补测又要留什么

**文档版现在就能拍。** 用[随稿报价单](拍摄报价单.pdf)录制翻页、划线和手算，再拍下表的原文小节。第 2 页是干净的整页图片，不能代表歪斜、污渍或低分辨率的真实扫描件。阅读器自带的图片识字可能让字也能被选中，别拿这个现象当转换器跑过 OCR 的证据。拍屏时裁掉账号、通知和本地路径。

**补测版只用已有且获准的本地环境或用户提供的原始记录。** 不够条件就留在文档版。所有方案用同一个原始 PDF、完整两页、未修订输出，不预先给任何一方补文字层，不加后续问答模型。记录版本、设备、识字引擎与语言、已有模型版本、联网状态及各项开关。下列是拟比较的工作方式，不是默认设置大赛：

- MarkItDown：内置 PDF 转换器，关闭插件，不接云服务。若另有 OCR 增强结果，另列配置，别替换原组。
- Docling：本地表格结构识别和整页 OCR，记录支持中文的实际引擎与语言。整页模式也会重新识读第 1 页，留意原有数字是否变化。
- MinerU：本地解析，明确选 `basic`、`ocr_mode=ocr`，不是把本地 SDK 默认的 `standard` 叫作 Basic。按实际条件保留 Markdown 和结构化结果。

**先盲查 Markdown，再揭原件。** 镜头依次拍：原文件及页数 → 配置 → 未修改的 Markdown → 对应原页 → 必要时对照 JSON。逐项记「正确 / 有误 / 无法判定 / 未测」，没有运行环境不算识别失败。验收标准如下，不是工具输出：

| 验收项 | 人工答案与判读 |
| --- | --- |
| 第 1 页表头与数据 | 领夹麦：数量 2、单价 120、小计 240；补光灯：数量 1、单价和小计均为 240；报价合计 480。允许不同表格语法，不接受只剩一串无法归属的数字。 |
| 第 2 页约定 | 单独记编号 `B17` 能否辨认，再查「领夹麦、免收 1 支、按单价抵扣」三处意思。把 `1` 读成 `I` 和整页丢失是两类问题。 |
| 交付能否独立使用 | 只看 Markdown 能否说明减免依据并手算得 360？不能时，查结构化结果能否定位问题；额外文件能补救，不等于原先的 Markdown 已经合格。 |

### 证据索引与选材说明

核对日 **2026-12-30**。按官方发布标签定位，未用浮动主分支代替发布版；这里记录的是标签而非提交 SHA。没有核对吞吐、识别率和单次价格。

| 事实与边界 | 一手出处及拍摄定位 |
| --- | --- |
| MarkItDown 的定位、可选插件与不提供客户端时跳过 OCR | `microsoft/markitdown@v0.1.10`：[README.md](https://raw.githubusercontent.com/microsoft/markitdown/v0.1.10/README.md) 的首段、Plugins、markitdown-ocr Plugin。不能据此推断图片页实际读出了什么。 |
| 词位置、候选列和普通文本路径 | 同标签：[PDF 转换源码](https://raw.githubusercontent.com/microsoft/markitdown/v0.1.10/packages/markitdown/src/markitdown/converters/_pdf_converter.py) 搜 `_extract_form_content_from_words`、`num_columns` 和 `_convert_pdf`，再看[底层适配](https://raw.githubusercontent.com/microsoft/markitdown/v0.1.10/packages/markitdown/src/markitdown/converter_utils/_pdf.py)的 `open_pdf` 与 `extract_text`。 |
| 表格对象、可用时的位置与来源、整页识字 | `docling-project/docling@v2.159.2`：[文档结构](https://raw.githubusercontent.com/docling-project/docling/v2.159.2/docs/concepts/docling_document.md) 搜 `tables`、`Provenance`；[官方例子](https://raw.githubusercontent.com/docling-project/docling/v2.159.2/docs/examples/full_page_ocr.py) 搜 `FULL_PAGE`、`do_table_structure`。不保证逐格都能回溯。 |
| MinerU 的小模型档、默认档与两种导出 | `opendatalab/MinerU@mineru-4.5.7-released`：[档位](https://raw.githubusercontent.com/opendatalab/MinerU/mineru-4.5.7-released/docs/zh/usage/tiers.md)、[本地解析参数](https://raw.githubusercontent.com/opendatalab/MinerU/mineru-4.5.7-released/docs/next/sdk/parser.md)、[SDK 导出](https://raw.githubusercontent.com/opendatalab/MinerU/mineru-4.5.7-released/docs/zh/usage/sdk_api.md)。不把 Basic 当作无模型模式。 |

**为什么不是五家？** [DS4SD/docling 旧地址](https://github.com/DS4SD/docling)现在指向 [docling-project/docling](https://github.com/docling-project/docling)，算同一个项目。MinerU 仓库内另有 [mineru Skill](https://raw.githubusercontent.com/opendatalab/MinerU/mineru-4.5.7-released/skills/mineru/SKILL.md)，它告诉 Agent 怎样使用底层工具，不是一套新的 PDF 识别引擎。

**下一期可接「一天吃透一个 Skill」：第 12 页去哪了？** 上面这份技能说明的 `Read from a file` 和 `Convert and export` 写着两个不同的默认范围：文档库读取 PDF 时默认先取前 10 页，一次性转换入口默认取全部页。假设把 B17 放到第 12 页，Agent 得能看出材料没读完，继续取证并报出页码。这个选题考的是技能如何安排取证，不是换个模型识字。规则已经可查，Agent 实际会不会续读仍待验证。
