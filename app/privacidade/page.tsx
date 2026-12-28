import type { Metadata } from "next";
import LegalPage, { Responsible } from "@/components/LegalPage";

export const metadata: Metadata = { title: "Privacidade | Helivo" };

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacidade"
      intro="Quais dados o Helivo usa, para quê, com quem compartilha e como você pede para apagar."
      sections={[
        {
          title: "Quem é responsável pelos dados",
          body: (
            <>
              <p>
                <strong>Se você fez uma simulação:</strong> a empresa de energia solar que aparece no topo do simulador é a
                responsável pelos seus dados. O Helivo guarda e organiza os dados para ela.
              </p>
              <p>
                <strong>Se você tem uma conta no Helivo:</strong> nós somos os responsáveis pelos dados da sua conta.
              </p>
              <Responsible />
            </>
          ),
        },
        {
          title: "Dados de quem simula",
          body: (
            <>
              <ul>
                <li>Nome, WhatsApp, cidade, valor da conta de luz, tipo de imóvel e de telhado.</li>
                <li>O resultado da simulação e, se houver, a proposta, quando ela foi aberta e a sua resposta.</li>
                <li>
                  A foto da conta de luz, só se você enviar. Uma inteligência artificial lê a conta, e o arquivo não fica
                  guardado no Helivo.
                </li>
                <li>As perguntas feitas ao assistente virtual, usadas para responder na hora. Não guardamos a conversa.</li>
              </ul>
              <p>Usamos esses dados para calcular a simulação e para a empresa entrar em contato, como você pediu.</p>
            </>
          ),
        },
        {
          title: "Dados de quem tem conta",
          body: (
            <ul>
              <li>Nome, e-mail, senha protegida, WhatsApp, logo e preços da empresa.</li>
              <li>Histórico de pagamentos: valor, data e situação. Não vemos nem guardamos os dados do cartão.</li>
            </ul>
          ),
        },
        {
          title: "Com quem compartilhamos",
          body: (
            <>
              <p>Não vendemos dados. Usamos estes serviços para o Helivo funcionar:</p>
              <ul>
                <li>Supabase, para banco de dados e login.</li>
                <li>Anthropic, para o assistente, os textos e a leitura da conta de luz.</li>
                <li>Mercado Pago, para os pagamentos das assinaturas.</li>
                <li>Resend, para avisar a empresa por e-mail quando você simula ou responde uma proposta.</li>
                <li>O serviço de hospedagem do site.</li>
              </ul>
              <p>Alguns deles podem processar dados fora do Brasil, com as proteções exigidas pela lei.</p>
              <p>Para calcular o sol da sua região, consultamos a NASA apenas com a localização aproximada da cidade.</p>
            </>
          ),
        },
        {
          title: "Cookies",
          body: <p>Usamos só os necessários para manter o login. Não usamos cookies de propaganda.</p>,
        },
        {
          title: "Por quanto tempo guardamos",
          body: (
            <p>
              Os dados de uma simulação ficam guardados até a empresa excluir o cadastro ou você pedir a exclusão. Registros
              de pagamento podem ficar por mais tempo, quando a lei exigir.
            </p>
          ),
        },
        {
          title: "Seus direitos",
          body: (
            <>
              <p>
                Pela Lei Geral de Proteção de Dados, você pode pedir para ver, corrigir ou apagar os seus dados, saber com
                quem foram compartilhados e deixar de receber contato.
              </p>
              <p>
                Se você fez uma simulação, fale primeiro com a empresa que aparece nela. Se não tiver resposta, escreva para
                nós. Você também pode reclamar à Autoridade Nacional de Proteção de Dados (ANPD).
              </p>
            </>
          ),
        },
      ]}
    />
  );
}
