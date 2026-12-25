import { createFileRoute, Link } from "@tanstack/react-router";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { Reveal } from "@/components/Reveal";
import { ArchPhoto, BookLink, SubHero, WhatsAppLink } from "@/components/site";
import portraitImage from "@/assets/dra-michelle-consultorio.webp";
import toothWine from "@/assets/brand/dente-vinho.svg";

export const Route = createFileRoute("/sobre")({
  head: () => ({
    meta: [
      { title: "Sobre | Dra. Michelle Barbosa Tiago" },
      {
        name: "description",
        content:
          "Conheça a Dra. Michelle Barbosa Tiago, cirurgiã-dentista especializada em odontologia estética e reabilitadora em Macapá, Amapá.",
      },
      { property: "og:title", content: "Sobre a Dra. Michelle Barbosa Tiago" },
      {
        property: "og:description",
        content:
          "Cirurgiã-dentista especializada em odontologia estética e reabilitadora em Macapá, Amapá.",
      },
      {
        property: "og:image",
        content: "https://dramichelletiago.com.br/assets/dra-michelle-consultorio.jpg",
      },
    ],
    links: [{ rel: "canonical", href: "https://dramichelletiago.com.br/sobre" }],
  }),
  component: Sobre,
});

function Sobre() {
  return (
    <>
      <SiteHeader />
      <main>
        <SubHero
          eyebrow="Cirurgiã-dentista · CRO-AP 596"
          title={
            <>
              Conheça a <em>Dra. Michelle</em>
            </>
          }
          aside={
            <div className="sub-photo">
              <ArchPhoto
                src={portraitImage}
                alt="Dra. Michelle Barbosa Tiago sorrindo no consultório, de jaleco rosa com estrelas"
                width={974}
                height={1218}
              />
            </div>
          }
        >
          <p className="hero-sub">
            Atendimento com hora marcada no bairro Alvorada, em Macapá, com tempo para conversar
            antes de decidir qualquer tratamento.
          </p>
          <div className="hero-ctas">
            <BookLink />
            <Link to="/tratamentos" className="btn btn-ghost">
              Ver tratamentos
            </Link>
          </div>
        </SubHero>

        <section className="bio" aria-labelledby="sobre-mim-titulo">
          <div className="wrap bio-grid">
            <div className="bio-side">
              <p className="kicker">A trajetória</p>
              <h2 id="sobre-mim-titulo">
                Sobre <em>mim</em>
              </h2>
              <div className="bio-facts" aria-hidden="true">
                <div className="bio-fact">
                  <strong>2004</strong>
                  <span>Formação em Odontologia</span>
                </div>
                <div className="bio-fact">
                  <strong>15 anos</strong>
                  <span>De Macapá como casa</span>
                </div>
                <div className="bio-fact">
                  <strong>Infantil</strong>
                  <span>Atendimento reconhecido</span>
                </div>
              </div>
            </div>
            {/* Texto oficial da Dra. Michelle: não reescrever. */}
            <div className="bio-text">
              <p className="bio-lead">
                Sou formada em Odontologia desde 2004, pela Faculdade de Odontologia de Anápolis, em
                Goiás.
              </p>
              <p>
                Cresci em uma família onde o cuidado era vocação. Filha de dentista, sigo os passos
                do meu pai. Filha de psicóloga, aprendi com a minha mãe o acolhimento, a escuta
                ativa e a leveza de enfrentar as dificuldades com calma. Costumo dizer que herdei o
                melhor de cada um deles, e é dessa combinação que nasceu a profissional que sou
                hoje.
              </p>
              <p>
                Há 15 anos, Macapá é a minha casa. Amo esta terra e aqui sigo a minha trajetória
                profissional, cuidando de pessoas e de famílias que, ao longo do tempo, tornaram-se
                parte da minha história.
              </p>
              <p>
                Ao longo da minha trajetória, realizei diversos cursos de aprimoramento, sempre em
                busca de atualização e de um atendimento cada vez melhor. Cada nova formação
                potencializa o meu amor pela Odontologia.
              </p>
              <p>
                Atendo adultos e crianças, e sou reconhecida pelo atendimento infantil. Meu
                compromisso é oferecer uma consulta acolhedora e humanizada, em que o paciente é
                sempre a minha maior prioridade.
              </p>
              <p>
                Sei que ir ao dentista pode despertar ansiedade, medo do desconhecido ou da dor,
                muitas vezes por causa de uma experiência difícil no passado. Por isso, caminho
                junto com cada paciente, escutando com atenção, respeitando o seu tempo e a sua
                história. Acompanhar a superação de adultos e crianças enche o meu coração de
                alegria. Cada avanço e cada conquista me fazem acreditar que estou no caminho certo.
              </p>
              <Reveal className="bio-highlight">
                <img src={toothWine} alt="" width={256} height={240} loading="lazy" />
                <p>
                  Minha maior felicidade é proporcionar conforto, bem-estar e autoestima, para que
                  você saia do consultório com o sorriso mais leve e a confiança renovada.
                </p>
              </Reveal>
              <div className="bio-closing">
                <p>
                  Venha conhecer o meu trabalho. Será um prazer cuidar de você e da sua família.
                </p>
                <div className="hero-ctas">
                  <BookLink />
                  <WhatsAppLink />
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="section" aria-labelledby="como-atendemos">
          <div className="wrap">
            <div className="sec-head">
              <div>
                <p className="kicker">Como atendemos</p>
                <h2 id="como-atendemos">
                  Primeiro a conversa,
                  <br />
                  depois o <em>tratamento</em>
                </h2>
              </div>
              <p>
                Nada é decidido sem você entender o porquê. A Dra. Michelle explica o que observou e
                sugere os próximos passos.
              </p>
            </div>
            <div className="steps">
              <Reveal>
                <article className="step">
                  <span className="num" aria-hidden="true">
                    01
                  </span>
                  <h3>Conversa e avaliação</h3>
                  <p>
                    Na primeira consulta, conversamos sobre suas prioridades e examinamos sua saúde
                    bucal, com tempo para tirar suas dúvidas.
                  </p>
                </article>
              </Reveal>
              <Reveal>
                <article className="step">
                  <span className="num" aria-hidden="true">
                    02
                  </span>
                  <h3>Plano no seu tempo</h3>
                  <p>
                    Os próximos passos são explicados com calma, respeitando o seu tempo e o que faz
                    seu sorriso ser seu.
                  </p>
                </article>
              </Reveal>
              <Reveal>
                <article className="step">
                  <span className="num" aria-hidden="true">
                    03
                  </span>
                  <h3>Hora marcada</h3>
                  <p>
                    As consultas não são por ordem de chegada. Na recepção, é só informar seu nome e
                    confirmar o horário.
                  </p>
                </article>
              </Reveal>
            </div>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
