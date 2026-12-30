import type {Metadata} from "next";
import Link from "next/link";
import {
    FaArrowRight,
    FaBolt,
    FaBoxOpen,
    FaCloud,
    FaCodeBranch,
    FaFileLines,
    FaGithub,
    FaLayerGroup,
    FaRoute,
    FaTerminal,
} from "react-icons/fa6";
import {CopyButton} from "./CopyButton";
import styles from "./colotok.module.css";

const githubUrl = "https://github.com/milkcocoa0902/Colotok";
const docsUrl = "https://milkcocoa0902.github.io/colotok/";
const version = "1.0.1";
const mavenUrl = "https://central.sonatype.com/artifact/io.github.milkcocoa0902/colotok";
const title = "Colotok — Kotlinのログを、行き先から自由に。";
const description = "ログの整形・付加情報・出力先をコードで組み合わせる、Kotlin Multiplatform対応のオープンソースロギングライブラリ。";
const dependency = `implementation("io.github.milkcocoa0902:colotok:${version}")`;

export const metadata: Metadata = {
    title,
    description,
    alternates: {canonical: "/works/colotok"},
    openGraph: {
        title,
        description,
        url: "/works/colotok",
        type: "website",
        locale: "ja_JP",
        images: [{
            url: "/assets/works/Colotok.png",
            width: 1442,
            height: 723,
            alt: "ColotokのロギングランタイムとProvider、Formatter、Context、SLF4J連携の関係図。",
        }],
    },
    twitter: {
        card: "summary_large_image",
        title,
        description,
        images: ["/assets/works/Colotok.png"],
        creator: "@milkcocoa0902",
    },
};

const features = [
    {
        icon: FaRoute,
        number: "01",
        label: "Providers",
        title: "書く処理と、届ける処理を分ける。",
        description: "Console・File・Streamを組み合わせ、同じログを必要な場所へ。独自のProviderを追加して、出力先を拡張することもできます。",
    },
    {
        icon: FaLayerGroup,
        number: "02",
        label: "Context & Format",
        title: "文字列の先に、文脈を残す。",
        description: "注文IDやリクエスト情報をログと一緒に記録。イベントをJSON形式で出力し、検索や分析に活用できます。",
    },
    {
        icon: FaBolt,
        number: "03",
        label: "Runtime",
        title: "非同期処理を、最後まで扱う。",
        description: "ログを一時的に蓄えるバッファから出力・終了処理まで管理。処理状況や出力先のエラーをメトリクスで把握できます。",
    },
];

const pipeline = [
    ["Record", "level · message · attributes", "ログ呼び出し時に時刻と属性を記録"],
    ["Context", "MDC snapshot", "MDCのスナップショットをイベントに保持"],
    ["Format", "text · structured JSON", "各ProviderでテキストやJSONへ整形"],
    ["Provide", "local · remote · custom", "複数の行き先へそれぞれ配信"],
] as const;

const destinations = [
    {icon: FaTerminal, name: "Console", detail: "組み込み · 開発中のログ出力", doc: "02-01-provider-configuration.html"},
    {icon: FaFileLines, name: "File / Stream", detail: "組み込み · ファイル保存／ストリーム出力", doc: "02-01-provider-configuration.html"},
    {icon: FaCloud, name: "Grafana Loki", detail: "追加モジュール · KMP", doc: "official-plugin.html"},
    {icon: FaCloud, name: "CloudWatch", detail: "追加モジュール · JVM", doc: "official-plugin.html"},
    {icon: FaCodeBranch, name: "SLF4J", detail: "1.7 / 2.x対応 · JVM", doc: "official-plugin.html"},
    {icon: FaBoxOpen, name: "Your Provider", detail: "独自の出力先へ拡張", doc: "custom-provider.html"},
];

const platforms = ["JVM", "Android", "JS / Node.js", "iOS / Simulator · Arm64", "macOS · Arm64"];
const modules = [
    ["colotok", "ログ出力・整形・組み込みProvider", "上記の全環境"],
    ["colotok-coroutines", "コルーチン連携・非同期出力", "上記の全環境"],
    ["colotok-loki", "Grafana Lokiへの出力", "上記の全環境"],
    ["colotok-cloudwatch", "CloudWatch Logsへの出力", "JVM"],
    ["colotok-slf4j / colotok-slf4j2", "SLF4J 1.7 / 2.xバインディング", "JVM"],
];

export default function ColotokPage() {
    return (
        <article className={styles.page}>
            <div className={styles.topbar}>
                <nav className={styles.breadcrumb} aria-label="パンくずリスト">
                    <ol role="list">
                        <li><Link href="/works">Works</Link></li>
                        <li aria-current="page">Colotok</li>
                    </ol>
                </nav>
                <nav className={styles.sectionNav} aria-label="Colotokのページ内ナビゲーション">
                    <a href="#features">特徴</a>
                    <a href="#destinations">出力先</a>
                    <a href="#quick-start">導入方法 <FaArrowRight aria-hidden="true" /></a>
                </nav>
            </div>

            <header className={styles.hero}>
                <div className={styles.heroCopy}>
                    <p className={styles.wordmark}>Colotok</p>
                    <p className={styles.eyebrow}>Kotlin Multiplatform logging runtime</p>
                    <h1>Kotlinのログを、<br /><span>行き先から自由に。</span></h1>
                    <p className={styles.heroDescription}>
                        開発中のConsoleから、本番のLokiまで。<br />
                        Colotokは、出力先とログの形式をコードで組み合わせる、
                        Kotlin Multiplatform対応のロギングライブラリです。
                    </p>
                    <div className={styles.heroActions}>
                        <a className={styles.primaryAction} href={githubUrl}><FaGithub aria-hidden="true" />GitHubで見る <FaArrowRight aria-hidden="true" /></a>
                        <a className={styles.secondaryAction} href="#quick-start">導入方法を見る</a>
                    </div>
                    <ul className={styles.signalList} role="list" aria-label="Colotokの基本情報">
                        <li><span className={styles.statusDot} aria-hidden="true" /><a href={`${githubUrl}/releases/tag/${version}`}>v{version}</a></li>
                        <li>Apache 2.0</li>
                        <li>Open source</li>
                    </ul>
                </div>

                <figure className={styles.runtimeVisual}>
                    <div className={styles.codeWindow}>
                        <div className={styles.windowBar}>
                            <span className={styles.fileLabel}>Application.kt · 設定省略</span>
                            <span className={styles.codeBadge}>Kotlin</span>
                        </div>
                        <pre role="region" tabIndex={0} aria-label="複数Providerの構成例。consoleとlokiの設定は省略"><code><span className={styles.keyword}>val</span> logger = <span className={styles.type}>ColotokLoggerContext</span>(){"\n"}
    .<span className={styles.method}>addProvider</span>(console){"\n"}
    .<span className={styles.method}>addProvider</span>(loki){"\n"}
    .<span className={styles.method}>getLogger</span>(){"\n\n"}
logger.<span className={styles.method}>info</span>({"\n"}
    <span className={styles.string}>&quot;Order accepted&quot;</span>,{"\n"}
    <span className={styles.attribute}>mapOf</span>(<span className={styles.string}>&quot;order_id&quot;</span> to <span className={styles.string}>&quot;A-1024&quot;</span>),{"\n"}
)</code></pre>
                        <div className={styles.eventRow}>
                            <p className={styles.outputLabel}>出力イメージ</p>
                            <p><span className={styles.eventLevel}>INFO</span><code>Order accepted</code></p>
                            <dl><div><dt>order_id</dt><dd>A-1024</dd></div></dl>
                        </div>
                    </div>
                    <div className={styles.routingLines} aria-hidden="true" />
                    <ul className={styles.routeOutputs} role="list" aria-label="この構成例のログ出力先">
                        <li><FaTerminal aria-hidden="true" /><div><strong>Console</strong><span>開発中の確認に</span></div></li>
                        <li><FaCloud aria-hidden="true" /><div><strong>Grafana Loki</strong><span>ログの集約・検索に</span></div></li>
                    </ul>
                    <figcaption>同じログを2つのProviderへ · console / lokiは設定済みのインスタンス</figcaption>
                </figure>
            </header>

            <div className={styles.platformStrip}>
                <p>Kotlin Multiplatform</p>
                <ul role="list" aria-label="対応プラットフォーム">
                    {platforms.map((platform) => <li key={platform}>{platform}</li>)}
                </ul>
            </div>

            <section className={styles.features} id="features" aria-labelledby="features-title">
                <div className={styles.sectionHeading}>
                    <p className={styles.sectionIndex}>Built as a runtime</p>
                    <h2 id="features-title">出力だけで終わらない、<br />ログの実行基盤。</h2>
                    <p>アプリケーションの出来事を、文脈とともに。<br />ログを書くコードを変えずに、用途に合わせて出力先を組み合わせられます。</p>
                </div>
                <ol className={styles.featureGrid} role="list">
                    {features.map((feature) => {
                        const Icon = feature.icon;
                        return (
                            <li key={feature.number}>
                                <div className={styles.featureMeta}>
                                    <span>{feature.number}</span>
                                    <Icon aria-hidden="true" />
                                </div>
                                <p>{feature.label}</p>
                                <h3>{feature.title}</h3>
                                <p>{feature.description}</p>
                            </li>
                        );
                    })}
                </ol>
                <div className={styles.pipelineHeading}>
                    <h3>ひとつのログが、行き先へ届くまで。</h3>
                    <p>ログに付加情報を添え、出力先ごとに形式を整えて届けます。</p>
                </div>
                <ol className={styles.pipeline} role="list">
                    {pipeline.map(([name, technology, itemDescription], index) => (
                        <li key={name}>
                            <span className={styles.pipelineNumber}>{String(index + 1).padStart(2, "0")}</span>
                            <div>
                                <p>{name}</p>
                                <strong>{technology}</strong>
                                <span>{itemDescription}</span>
                            </div>
                        </li>
                    ))}
                </ol>
            </section>

            <section className={styles.destinationsSection} id="destinations" aria-labelledby="destinations-title">
                <div className={styles.sectionHeading}>
                    <p className={styles.sectionIndex}>Route anywhere</p>
                    <h2 id="destinations-title">近くにも、遠くにも。</h2>
                    <p>Console、ファイル、クラウド。用途に合わせてProviderを追加。<br />SLF4Jを使う既存アプリとの連携や、独自の出力先への拡張もできます。</p>
                </div>
                <ul className={styles.destinationGrid} role="list">
                    {destinations.map((destination) => {
                        const Icon = destination.icon;
                        return (
                            <li key={destination.name}>
                                <a href={`${docsUrl}${destination.doc}`}>
                                    <Icon aria-hidden="true" />
                                    <div>
                                        <strong>{destination.name}</strong>
                                        <span>{destination.detail}</span>
                                    </div>
                                    <FaArrowRight aria-hidden="true" />
                                </a>
                            </li>
                        );
                    })}
                </ul>
            </section>

            <section className={styles.platformSection} aria-labelledby="platform-title">
                <div className={styles.sectionHeading}>
                    <p className={styles.sectionIndex}>Multiplatform at the core</p>
                    <h2 id="platform-title">共通コードのログを、<br />それぞれの環境へ。</h2>
                    <p>
                        基本機能とコルーチン・Loki連携は、複数のプラットフォームに対応。
                        JVMではSLF4JやCloudWatchとの連携も利用できます。
                    </p>
                </div>
                <div className={styles.platformList}>
                    <h3>対応プラットフォーム</h3>
                    <ul role="list">{platforms.map((platform) => <li key={platform}>{platform}</li>)}</ul>
                </div>
                <div className={styles.moduleSupport} id="module-support">
                    <div className={styles.tableScroll} role="region" aria-label="モジュールの対応環境" tabIndex={0}>
                        <table>
                            <caption>モジュールと対応環境 · {version}</caption>
                            <thead><tr><th scope="col">モジュール</th><th scope="col">用途</th><th scope="col">対応環境</th></tr></thead>
                            <tbody>{modules.map(([name, purpose, targets]) => (
                                <tr key={name}><th scope="row"><code>{name}</code></th><td>{purpose}</td><td>{targets}</td></tr>
                            ))}</tbody>
                        </table>
                    </div>
                    <p className={styles.tableHint}>横に収まらない場合は、表をスクロールして確認できます。</p>
                </div>
            </section>

            <section className={styles.quickStart} id="quick-start" aria-labelledby="quick-start-title">
                <div className={styles.quickStartCopy}>
                    <p className={styles.sectionIndex}>Quick start · v{version}</p>
                    <h2 id="quick-start-title">新しいアプリにも、<br />既存のコードにも。</h2>
                    <p>Maven Centralから基本モジュールを追加し、Providerを登録してログを出力。既存のJVMアプリケーションには、SLF4Jを通じて組み込めます。</p>
                    <div className={styles.quickLinks}>
                        <a href={`${docsUrl}01-colotok-introduce.html`}>
                            導入ドキュメント <FaArrowRight aria-hidden="true" />
                        </a>
                        <a href={mavenUrl}>
                            Maven Central <FaArrowRight aria-hidden="true" />
                        </a>
                    </div>
                </div>
                <div className={styles.installStack}>
                    <div className={styles.snippet}>
                        <div className={styles.snippetHeading}><p><span>01</span> build.gradle.kts</p><CopyButton text={dependency} /></div>
                        <pre role="region" tabIndex={0} aria-label="dependenciesブロックに追加するGradleの依存関係"><code><span className={styles.method}>implementation</span>(<span className={styles.string}>{`"io.github.milkcocoa0902:colotok:${version}"`}</span>)</code></pre>
                        <p className={styles.snippetNote}>JVM / Androidはdependenciesに、KMPはcommonMain.dependenciesに追加。</p>
                    </div>
                    <div className={styles.snippet}>
                        <div className={styles.snippetHeading}><p><span>02</span> Application.kt · Consoleへの出力</p></div>
                        <pre role="region" tabIndex={0} aria-label="ConsoleProviderを登録してログを出力する例。importは省略"><code><span className={styles.keyword}>val</span> logger = <span className={styles.type}>ColotokLoggerContext</span>(){"\n"}
    .<span className={styles.method}>addProvider</span>({"\n"}
        <span className={styles.type}>ConsoleProvider</span>(<span className={styles.type}>ConsoleProviderConfig</span>()){"\n"}
    ){"\n"}
    .<span className={styles.method}>getLogger</span>(){"\n\n"}
logger.<span className={styles.method}>info</span>(<span className={styles.string}>&quot;Hello, Colotok!&quot;</span>)</code></pre>
                        <p className={styles.snippetNote}>importは省略。設定の詳細は導入ドキュメントへ。</p>
                    </div>
                </div>
                <aside className={styles.integrationCopy} aria-labelledby="integration-title">
                    <FaCodeBranch aria-hidden="true" />
                    <div>
                        <p className={styles.sectionIndex}>SLF4J連携 · JVM</p>
                        <h3 id="integration-title">いつものログ呼び出しを、そのまま。</h3>
                        <p>JVMではSLF4Jのバックエンドとしても利用可能。アプリや依存ライブラリがSLF4Jに出力するログを、Colotokで扱えます。</p>
                    </div>
                    <a href={`${docsUrl}official-plugin.html`}>SLF4J連携を見る <FaArrowRight aria-hidden="true" /></a>
                </aside>
            </section>

            <footer className={styles.finalCta}>
                <div><p className={styles.sectionIndex}>Open source on GitHub</p>
                    <h2>ログの流れを、<br />コードで設計しよう。</h2>
                    <p>Colotokは、Apache 2.0ライセンスで公開している<br />オープンソースプロジェクトです。</p>
                </div>
                <div className={styles.finalActions}>
                    <a className={styles.primaryAction} href={githubUrl}><FaGithub aria-hidden="true" />GitHubでColotokを見る <FaArrowRight aria-hidden="true" /></a>
                    <a className={styles.footerDocs} href={docsUrl}>ドキュメントを読む <FaArrowRight aria-hidden="true" /></a>
                </div>
            </footer>
        </article>
    );
}
