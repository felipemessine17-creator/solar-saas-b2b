import type { Metadata } from "next";
import Link from "next/link";
import LegalPage, { Responsible } from "@/components/LegalPage";
import { formatBRL } from "@/lib/format";
import { REFUND_DAYS } from "@/lib/refund";
import { PLANS, TRIAL_DAYS } from "@/lib/subscription";

export const metadata: Metadata = { title: "Termos de uso | Helivo" };

export default function TermsPage() {
  return (
    <LegalPage
      title="Termos de uso"
      intro="As regras para usar o Helivo, em linguagem direta."
      sections={[
        {
          title: "O que é o Helivo",
          body: (
            <>
              <p>
                Uma ferramenta para empresas de energia solar receberem simulações, organizarem clientes e enviarem
                propostas.
              </p>
              <Responsible />
            </>
          ),
        },
        {
          title: "Teste grátis e assinatura",
          body: (
            <ul>
              <li>O teste dura {TRIAL_DAYS} dias e não pede cartão.</li>
              <li>
                Depois, o plano mensal custa {formatBRL(PLANS.mensal.price)} e o anual, {formatBRL(PLANS.anual.price)}.
              </li>
              <li>Nada é cobrado automaticamente. Você paga cada período pelo Mercado Pago, quando quiser renovar.</li>
              <li>Se a assinatura vencer, o seu link sai do ar, mas os seus clientes continuam guardados.</li>
              <li>Se um pagamento for estornado, os dias que ele deu e ainda não foram usados são retirados.</li>
              <li>
                Você pode cancelar quando quiser. Se cancelar em até {REFUND_DAYS} dias depois do primeiro pagamento,
                devolvemos o valor inteiro, pelo mesmo meio do pagamento. É só usar a tela de assinatura.
              </li>
              <li>
                Depois desse prazo, para cancelar basta não renovar. O período já pago continua valendo até o fim e não
                é devolvido em partes, exceto quando a lei exigir.
              </li>
            </ul>
          ),
        },
        {
          title: "Os cálculos são estimativas",
          body: (
            <p>
              A economia, a geração e o retorno dependem do consumo, do clima, da tarifa, das regras da distribuidora e
              do local da instalação. A empresa que envia a proposta é responsável por conferir os números, fazer a
              visita técnica e cumprir o que oferecer. O Helivo não vende nem instala sistemas de energia solar.
            </p>
          ),
        },
        {
          title: "O que esperamos de você",
          body: (
            <ul>
              <li>Informar preços e condições verdadeiros.</li>
              <li>Chamar só quem pediu contato e parar quando a pessoa pedir.</li>
              <li>Cuidar da sua senha e dos dados dos seus clientes, seguindo a Lei Geral de Proteção de Dados.</li>
              <li>
                Não usar o Helivo para golpes, mensagens em massa ou para tentar acessar dados de outras empresas.
              </li>
            </ul>
          ),
        },
        {
          title: "Disponibilidade e mudanças",
          body: (
            <p>
              Trabalhamos para manter o Helivo no ar, mas pode haver pausas e falhas. Se mudarmos o preço ou estes
              termos, avisamos antes, e a mudança não afeta o período que você já pagou.
            </p>
          ),
        },
        {
          title: "Encerrar a conta",
          body: (
            <p>
              Você pode parar quando quiser. Para apagar a conta e os dados, fale com o suporte. Contas usadas contra
              estes termos podem ser suspensas. Veja também a nossa página de{" "}
              <Link href="/privacidade">privacidade</Link>.
            </p>
          ),
        },
      ]}
    />
  );
}
