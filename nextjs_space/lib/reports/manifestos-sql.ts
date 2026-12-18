/**
 * Relatório "Manifestos por representante": consulta executada no banco do ERP.
 * É fixa no código (não vem do navegador) e roda em transação somente leitura.
 * Parâmetros: $1 = data inicial, $2 = data final (inclusive), no formato yyyy-mm-dd.
 */
export const MANIFESTOS_SQL = `
WITH base AS (
    SELECT
        id_ctrc,
        clirem.razsoccli AS remetente,
        clides.razsoccli AS destinatario,
        numeroctr,
        numeroman,
        empman,
        dataman,
        codvei,
        placavei,
        nomemot,
        localoriman,
        localdesman,
        tipocalcman,
        observman,
        vlrvalepedagioman AS pedagio,
        vlrvalepedagioman,
        CASE
            WHEN resppgvalepedman = 4 THEN 'REV'
            WHEN resppgvalepedman = 0 THEN 'CLI'
            ELSE 'SEM PEDG'
        END AS resp_ped,
        rep.codrep,
        rep.razsocrep,
        pertoleranciaman,
        obsliberacaoman,
        id_manifesto,
        totalman,
        pesoman,
        coalesce(pesoctr, pesobruntf) AS pesoctr,
        coalesce(totalprestctr, 0) + coalesce(totalntntf, 0) AS totalprestctr,
        vlricmsctr,
        percicmsctr,
        valicmsretctr,
        valpisctr,
        valcofinsctr,
        vlrmerctr,
        vlrdifaufinictr,
        vlrdifauffimctr,
        dpadictr,
        fretetonman,
        adfretetonman,
        descontoman,
        descontosegman,
        descargaman,
        pedagioman,
        opsimpprv,
        tipoprv,
        CASE
            WHEN tppropprv IN ('T','D') THEN 'T' ELSE 'P' END AS tppropprv,
        resppgvalepedman,
        ht.histhcm AS Custo_extra,

        -- vlrmanifesto: rateio do frete do manifesto por PESO do CTRC
        ((totalman / nullif((
            SELECT coalesce(sum(pesoctr), 0) + coalesce(sum(pesobruntf), 0)
            FROM itensman
            LEFT JOIN ctrc ON ctrcitm_id = id_ctrc
            LEFT JOIN notafiscal ON notafiscalitm_id = id_notafiscal
            WHERE numeroitm_id = id_manifesto
        ), 0) * 1000) * coalesce(pesoctr, pesobruntf) / 1000) AS vlrmanifesto,

        -- rateiooutros (créditos "outrosvalman" ratados pelo valor do CTRC)
        ROUND(
            CASE
                WHEN (SELECT sum(totalprestctr) FROM ctrc WHERE manifestoctr_id = id_manifesto) > 0
                THEN (100 * (coalesce(totalprestctr,0) + coalesce(totalntntf,0)) /
                      (SELECT sum(totalprestctr) FROM ctrc WHERE manifestoctr_id = id_manifesto)
                      * (coalesce((
                            SELECT sum(outrosvalman.valorovm)
                            FROM outrosvalman
                            LEFT JOIN tpmovmanifesto ON tpmovmanifesto.id_tpmovmanifesto = outrosvalman.tpmovmanovm_id
                            WHERE tpmovmanifesto.tipotmm::text = 'C'::text
                              AND outrosvalman.manifestoovm_id = manifesto.id_manifesto
                        ), 0::double precision) / 100))
                ELSE 0
            END::numeric,
        2) AS rateiooutros,

        -- outroscredito / outrosdebito
        (SELECT SUM(valorovm) FROM outrosvalman
            LEFT JOIN tpmovmanifesto ON id_tpmovmanifesto = tpmovmanovm_id
           WHERE manifestoovm_id = id_manifesto AND tipotmm = 'C') AS outroscredito,
        (SELECT SUM(valorovm) FROM outrosvalman
            LEFT JOIN tpmovmanifesto ON id_tpmovmanifesto = tpmovmanovm_id
           WHERE manifestoovm_id = id_manifesto AND tipotmm = 'D') AS outrosdebito,

        -- rateiovalepedagio (só quando responsabilidade = 4/REV)
        CASE
            WHEN resppgvalepedman = 4
                 AND (SELECT sum(totalprestctr) FROM ctrc WHERE manifestoctr_id = id_manifesto) > 0
            THEN (((coalesce(totalprestctr,0) + coalesce(totalntntf,0)) * 100) /
                  (SELECT sum(totalprestctr) FROM ctrc WHERE manifestoctr_id = id_manifesto))
                  * vlrvalepedagioman / 100
            ELSE 0
        END AS rateiovalepedagio,

        -- rateios de desconto/descarga/pedágio (por peso do CTRC)
        (coalesce(pesoctr, pesobruntf) / coalesce(nullif(pesoman,0),1)) * descontosegman AS rateiodescontosegman,
        (coalesce(pesoctr, pesobruntf) / coalesce(nullif(pesoman,0),1)) * descontoman    AS rateiodescontoman,
        (coalesce(pesoctr, pesobruntf) / coalesce(nullif(pesoman,0),1)) * descargaman    AS rateiodescargaman,
        (coalesce(pesoctr, pesobruntf) / coalesce(nullif(pesoman,0),1)) * pedagioman     AS rateiopedagioman,

        (totalprestctr * 100 / nullif(100 - dpadictr, 0)) * (dpadictr / 100) AS totadcional,

        -- crédito PIS/COFINS por CTRC (rateado por peso)
        CASE
            WHEN (opsimpprv = 'S' OR tipoprv = 'F') AND tppropprv <> 'P'
                THEN (((totalman / nullif(pesoman, 0) * 1000) * coalesce(pesoctr, pesobruntf)) / 1000) * 0.067
            WHEN (opsimpprv = 'N' OR tipoprv = 'J') AND tppropprv <> 'P'
                THEN (((totalman / nullif(pesoman, 0) * 1000) * coalesce(pesoctr, pesobruntf)) / 1000) * 0.0925
            ELSE 0
        END AS vlrcredpiscofins
    FROM manifesto
    LEFT JOIN itensman ON id_manifesto = numeroitm_id
    LEFT JOIN parfrota ON emppfr = empman
    LEFT JOIN ctrc ON id_ctrc = ctrcitm_id
    LEFT JOIN notafiscal ON id_notafiscal = notafiscalitm_id
    LEFT JOIN produto ON codproctr_id = id_produto
    LEFT JOIN serienf ON id_serienf = coalesce(seriectr_id, serientf_id)
    LEFT JOIN tpctrc ON id_tpctrc = tpctrcctr_id
    LEFT JOIN clientes clirem ON clirem.id_clientes = coalesce(cliremctr_id, cliententf_id)
    LEFT JOIN clientes clides ON clides.id_clientes = coalesce(clidesctr_id, cliententf_id)
    LEFT JOIN veiculo ON id_veiculo = veiculoman_id
    LEFT JOIN motorista ON id_motorista = coalesce(codmotman_id, codmotvei_id)
    LEFT JOIN propvei ON id_propvei = propveiman_id
    LEFT JOIN estado ufdes ON ufdes.id_estado = clides.ufcli_id
    LEFT JOIN empresa ON codemp = empman
    LEFT JOIN rotas ON id_rotas = codrotaman_id
    LEFT JOIN repres ON repres.id_repres = coalesce(codrepctr_id, codrepntf_id)
    LEFT JOIN repres rep ON rep.id_repres = represman_id
    LEFT JOIN gruporep ON id_gruporep = repres.grprep_id
    LEFT JOIN grupoprop ON id_grupoprop = codgrupopropprv_id
    LEFT JOIN cidade cidori ON cidori.id_cidade = cidoriman_id
    LEFT JOIN cidade ciddest ON ciddest.id_cidade = ciddestman_id
    LEFT JOIN tabfixas ON id_tabfixas = tpmancompman_id
    LEFT JOIN histman ht ON ht.manifesto_id = id_manifesto AND ht.histhcm = 'Custo extra: S'
    WHERE 1 = 1
        AND dataman >= $1::date
        AND dataman < ($2::date + 1)
        AND not coalesce(situacaoctr, 1) in (4, 7)
        AND (codemp between '001' and '099')
        AND ((codser <> 'V') and (codser <> 'COL') or (codser is null))
        AND ((rep.codrep <> 179) and (rep.codrep <> 396) and (rep.codrep <> 213) or (rep.codrep is null))
),

agregado AS (
    SELECT
        numeroman,
        empman,
        MAX(remetente)     AS remetente,
        MAX(destinatario)  AS destinatario,
        MAX(dataman)       AS dataman,
        MAX(codvei)        AS codvei,
        MAX(placavei)      AS placavei,
        MAX(razsocrep)     AS razsocrep,
        MAX(codrep)        AS codrep,
        MAX(nomemot)       AS nomemot,
        MAX(localoriman)   AS localoriman,
        MAX(localdesman)   AS localdesman,
        MAX(tipocalcman)   AS tipocalcman,
        MAX(resp_ped)      AS resp_ped,
        MAX(pedagio)       AS pedagio,
        MAX(observman)     AS observman,
        MAX(obsliberacaoman) AS obsliberacaoman,
        MAX(pertoleranciaman) AS pertoleranciaman,
        MAX(fretetonman)   AS fretetonman,
        MAX(adfretetonman) AS adfretetonman,
        MAX(percicmsctr)   AS percicmsctr,
        MAX(tppropprv)     AS tppropprv,
        MAX(numeroctr)     AS numeroctr,
        SUM(pesoctr)                                          AS peso,
        SUM(totalprestctr)                                    AS vlr_ctrc,
        SUM(vlrmanifesto) + SUM(rateiooutros) + SUM(rateiovalepedagio) AS vlr_frete,
        SUM(vlricmsctr)                                       AS icms,
        SUM(valicmsretctr)                                    AS valor_icms_retido,
        SUM(valpisctr)                                        AS valpisctr,
        SUM(valcofinsctr)                                     AS valcofinsctr,
        SUM(vlrmerctr)                                        AS vlrmerctr,
        SUM(vlrdifaufinictr)                                  AS vlrdifaufinictr,
        SUM(vlrdifauffimctr)                                  AS vlrdifauffimctr,
        SUM(totadcional)                                      AS totadcional,
        SUM(rateiodescontosegman)                             AS rateiodescontosegman,
        SUM(rateiodescontoman)                                AS rateiodescontoman,
        SUM(rateiodescargaman)                                AS rateiodescargaman,
        SUM(rateiopedagioman)                                 AS rateiopedagioman,
        MAX(outroscredito)                                    AS outroscredito,
        MAX(outrosdebito)                                     AS outrosdebito,
        COALESCE(SUM(vlrcredpiscofins), 0)                    AS vlr_credito_piscofins,
        MAX(Custo_extra)                                      AS Custo_extra
    FROM base
    GROUP BY numeroman, empman
),

calculo AS (
    SELECT
        *,
        CASE
            WHEN icms > 0 AND valor_icms_retido > 0 THEN icms
            WHEN icms <= 0 AND valor_icms_retido > 0 THEN valor_icms_retido
            WHEN icms >= 0 THEN icms
            ELSE 0
        END AS icms_ajustado,
        (vlr_ctrc - vlr_frete) AS lucro_br,
        CASE WHEN peso > 0 THEN (vlr_ctrc / (peso / 1000)) ELSE 0 END AS fretectrcton
    FROM agregado
)
SELECT
    numeroman,
    empman,
    numeroctr,
    codvei,
    remetente,
    destinatario,
    localoriman,
    localdesman,
    placavei,
    razsocrep,
    codrep,
    nomemot,
    to_char(dataman::date, 'YYYY-MM-DD') AS dataman,
    tipocalcman,
    resp_ped,
    pedagio,
    observman,
    obsliberacaoman,
    pertoleranciaman,
    fretetonman,
    adfretetonman,
    peso,
    vlr_ctrc,
    vlr_frete,
    vlrmerctr,
    percicmsctr,
    icms_ajustado,
    valor_icms_retido,
    valpisctr,
    valcofinsctr,
    vlrdifaufinictr,
    vlrdifauffimctr,
    totadcional,
    rateiodescontosegman,
    rateiodescontoman,
    rateiodescargaman,
    rateiopedagioman,
    outroscredito,
    outrosdebito,
    fretectrcton,
    tppropprv,
    Custo_extra,
    lucro_br AS lucro_br_r,
    ( (lucro_br - (icms_ajustado + valcofinsctr + valpisctr)) ) AS lucro_lic_r,
    ROUND(
        (
            ( ( (lucro_br - (icms_ajustado + valcofinsctr + valpisctr))  )
              / NULLIF(vlr_ctrc, 0) ) * 100
        )::numeric
    , 2) AS mlic_percentual,

    -- ARRAY JSON COM TODOS OS CTRCs DO MANIFESTO (detalhes)
    COALESCE(
      (
        SELECT json_agg(
          json_build_object(
            'id_ctrc', b.id_ctrc,
            'numeroctr', b.numeroctr,
            'remetente', b.remetente,
            'destinatario', b.destinatario,
            'localoriman', b.localoriman,
            'localdesman', b.localdesman,
            'vlrmerctr', b.vlrmerctr,
            'totctrc', b.totalprestctr,
            'pesoctr', b.pesoctr,
            'valpisctr', b.valpisctr,
            'valcofinsctr', b.valcofinsctr,
            'vlricmsctr', b.vlricmsctr,
            'percicmsctr', b.percicmsctr,
            'valicmsretctr', b.valicmsretctr
          )
        )
        FROM base b
        WHERE b.numeroman = calculo.numeroman
          AND b.empman = calculo.empman
      ), '[]'::json
    ) AS detalhes

FROM calculo
ORDER BY numeroman, empman
`
