<?php
/**
 * Module SAV Helper AI
 *
 * Ajoute un bouton IA dans les tickets SAV (AdminCustomerThreads).
 * Au clic, une modale affiche un prompt contextualisé prêt à coller
 * dans ChatGPT, Claude, Gemini ou tout autre chatbot.
 *
 * Compatible PrestaShop 1.6 → 8
 *
 * @author  Frederic Marie
 * @license MIT
 */

if (!defined('_PS_VERSION_')) {
    exit;
}

class Savhelperai extends Module
{
    public function __construct()
    {
        $this->name          = 'savhelperai';
        $this->tab           = 'administration';
        $this->version       = '1.0.0';
        $this->author        = 'Créa2média';
        $this->need_instance = 0;
        $this->bootstrap     = true;

        parent::__construct();

        $this->displayName = $this->l('SAV Helper AI');
        $this->description = $this->l(
            'Ajoute un bouton IA dans les tickets SAV pour générer un prompt '
            . 'contextualisé, prêt à coller dans n\'importe quel chatbot.'
        );
        $this->confirmUninstall       = $this->l('Désinstaller SAV Helper AI ?');
        $this->ps_versions_compliancy = array('min' => '1.6.0.0', 'max' => _PS_VERSION_);
    }

    // =========================================================================
    // Installation / désinstallation
    // =========================================================================

    public function install()
    {
        return parent::install()
            && $this->registerHook('displayBackOfficeHeader');
    }

    public function uninstall()
    {
        Configuration::deleteByName('SAVHELPERAI_SHOP_CONTEXT');
        Configuration::deleteByName('SAVHELPERAI_CUSTOM_INSTRUCTIONS');

        return parent::uninstall();
    }

    // =========================================================================
    // Page de configuration
    // =========================================================================

    public function getContent()
    {
        $output = '';

        if (Tools::isSubmit('submitSavhelperai')) {
            Configuration::updateValue(
                'SAVHELPERAI_SHOP_CONTEXT',
                Tools::getValue('SAVHELPERAI_SHOP_CONTEXT')
            );
            Configuration::updateValue(
                'SAVHELPERAI_CUSTOM_INSTRUCTIONS',
                Tools::getValue('SAVHELPERAI_CUSTOM_INSTRUCTIONS')
            );
            $output .= $this->displayConfirmation($this->l('Configuration enregistrée.'));
        }

        return $output . $this->renderConfigForm();
    }

    protected function renderConfigForm()
    {
        $fieldsForm = array(
            array(
                'form' => array(
                    'legend' => array(
                        'title' => $this->l('Paramètres du prompt IA'),
                        'icon'  => 'icon-magic',
                    ),
                    'input' => array(
                        array(
                            'type'  => 'textarea',
                            'label' => $this->l('Contexte & spécialité de la boutique'),
                            'name'  => 'SAVHELPERAI_SHOP_CONTEXT',
                            'rows'  => 5,
                            'cols'  => 80,
                            'desc'  => $this->l(
                                'Décrivez votre boutique et sa spécialité. Ce texte est inséré '
                                . 'au début de chaque prompt pour contextualiser l\'IA. '
                                . 'Exemple : "Boutique spécialisée en modélisme : maquettes plastiques, '
                                . 'trains miniatures, voitures RC, drones et figurines. '
                                . 'Clientèle de passionnés et de collectionneurs."'
                            ),
                        ),
                        array(
                            'type'  => 'textarea',
                            'label' => $this->l('Instructions supplémentaires (optionnel)'),
                            'name'  => 'SAVHELPERAI_CUSTOM_INSTRUCTIONS',
                            'rows'  => 4,
                            'cols'  => 80,
                            'desc'  => $this->l(
                                'Instructions additionnelles ajoutées à la fin de la section '
                                . 'INSTRUCTIONS du prompt. Exemple : "En cas de litige, propose '
                                . 'systématiquement un avoir." ou "Notre délai de traitement est de 48h ouvrées."'
                            ),
                        ),
                    ),
                    'submit' => array(
                        'title' => $this->l('Enregistrer'),
                        'class' => 'btn btn-default pull-right',
                    ),
                ),
            ),
        );

        $helper                        = new HelperForm();
        $helper->module                = $this;
        $helper->name_controller       = $this->name;
        $helper->token                 = Tools::getAdminTokenLite('AdminModules');
        $helper->currentIndex          = AdminController::$currentIndex . '&configure=' . $this->name;
        $helper->default_form_language = (int) Configuration::get('PS_LANG_DEFAULT');
        $helper->submit_action         = 'submitSavhelperai';
        $helper->title                 = $this->displayName;

        $helper->fields_value = array(
            'SAVHELPERAI_SHOP_CONTEXT'        => Configuration::get('SAVHELPERAI_SHOP_CONTEXT'),
            'SAVHELPERAI_CUSTOM_INSTRUCTIONS' => Configuration::get('SAVHELPERAI_CUSTOM_INSTRUCTIONS'),
        );

        return $helper->generateForm($fieldsForm);
    }

    // =========================================================================
    // Hook : injection script + données dans l'en-tête admin
    // =========================================================================

    public function hookDisplayBackOfficeHeader()
    {
        $controller       = Tools::getValue('controller');
        $idCustomerThread = (int) Tools::getValue('id_customer_thread');

        if ($controller !== 'AdminCustomerThreads' || $idCustomerThread <= 0) {
            return '';
        }

        try {
            $prompt = $this->buildPrompt($idCustomerThread);
        } catch (Exception $e) {
            return '';
        }

        if (empty($prompt)) {
            return '';
        }

        $data = array(
            'prompt'   => $prompt,
            'threadId' => $idCustomerThread,
            'labels'   => array(
                'title'    => $this->l('Assistant IA \u2013 SAV n\u00b0'),
                'subtitle' => $this->l(
                    'Copiez ce contexte et collez-le dans ChatGPT, Claude, Gemini ou tout autre chatbot IA.'
                ),
                'btnText'  => $this->l('Assistant IA'),
                'copy'     => $this->l('Copier le contexte'),
                'close'    => $this->l('Fermer'),
                'copied'   => $this->l('Copié dans le presse-papier !'),
            ),
        );

        // Encodage sécurisé pour injection dans un contexte <script>
        $jsonData = json_encode(
            $data,
            JSON_HEX_TAG | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_HEX_AMP | JSON_UNESCAPED_UNICODE
        );

        $cssUrl = $this->_path . 'views/css/savhelperai.css?v=' . urlencode($this->version);
        $jsUrl  = $this->_path . 'views/js/savhelperai.js?v='  . urlencode($this->version);

        return '<link rel="stylesheet" type="text/css" href="'
            . htmlspecialchars($cssUrl, ENT_QUOTES, 'UTF-8') . '">' . "\n"
            . '<script type="text/javascript">var savHelperAI = ' . $jsonData . ';</script>' . "\n"
            . '<script type="text/javascript" src="'
            . htmlspecialchars($jsUrl, ENT_QUOTES, 'UTF-8')
            . '"></script>';
    }

    // =========================================================================
    // Construction du prompt IA
    // =========================================================================

    protected function buildPrompt($idCustomerThread)
    {
        $thread = new CustomerThread((int) $idCustomerThread);

        if (!Validate::isLoadedObject($thread)) {
            return '';
        }

        $shopName           = (string) Configuration::get('PS_SHOP_NAME');
        $shopContext        = trim((string) Configuration::get('SAVHELPERAI_SHOP_CONTEXT'));
        $customInstructions = trim((string) Configuration::get('SAVHELPERAI_CUSTOM_INSTRUCTIONS'));
        $adminLangId        = (int) $this->context->language->id;

        /* ---- Langue du client ---- */
        $language = new Language((int) $thread->id_lang);
        $langName = Validate::isLoadedObject($language) ? $language->name : 'Inconnue';

        /* ---- Informations client ---- */
        $customer  = null;
        $groupName = '';

        if ((int) $thread->id_customer > 0) {
            $customer = new Customer((int) $thread->id_customer);
            if (!Validate::isLoadedObject($customer)) {
                $customer = null;
            } else {
                $group = new Group((int) $customer->id_default_group);
                if (Validate::isLoadedObject($group)) {
                    $gNames    = $group->name;
                    $groupName = isset($gNames[$adminLangId])
                        ? $gNames[$adminLangId]
                        : (is_array($gNames) ? (string) reset($gNames) : '');
                }
            }
        }

        /* ---- Service / Département ---- */
        $contactName = '';
        if ((int) $thread->id_contact > 0) {
            $contact = new Contact((int) $thread->id_contact);
            if (Validate::isLoadedObject($contact)) {
                $cNames      = $contact->name;
                $contactName = isset($cNames[$adminLangId])
                    ? $cNames[$adminLangId]
                    : (is_array($cNames) ? (string) reset($cNames) : '');
            }
        }

        /* ---- Statistiques commandes ---- */
        $countOrders = 0;
        $totalOrders = 0.0;
        if ((int) $thread->id_customer > 0) {
            $orders = Order::getCustomerOrders((int) $thread->id_customer);
            if (is_array($orders)) {
                $countOrders = count($orders);
                foreach ($orders as $ord) {
                    $paid         = isset($ord['total_paid_real'])
                        ? $ord['total_paid_real']
                        : (isset($ord['total_paid']) ? $ord['total_paid'] : 0);
                    $totalOrders += (float) $paid;
                }
            }
        }

        /* ---- Employé assigné ---- */
        $employeeName = '';
        if ((int) $thread->id_employee > 0) {
            $employee = new Employee((int) $thread->id_employee);
            if (Validate::isLoadedObject($employee)) {
                $employeeName = trim($employee->firstname . ' ' . $employee->lastname);
            }
        }

        /* ---- Produit du fil ---- */
        $productName = '';
        if (isset($thread->id_product) && (int) $thread->id_product > 0) {
            $product = new Product((int) $thread->id_product, false, (int) $thread->id_lang);
            if (Validate::isLoadedObject($product) && !empty($product->name)) {
                $productName = is_array($product->name) ? (string) reset($product->name) : (string) $product->name;
            }
        }

        /* ---- Messages publics du fil, ordre chronologique ---- */
        $messages = Db::getInstance()->executeS(
            'SELECT cm.id_employee, cm.message, cm.date_add,'
            . ' e.firstname AS efirst, e.lastname AS elast'
            . ' FROM `' . _DB_PREFIX_ . 'customer_message` cm'
            . ' LEFT JOIN `' . _DB_PREFIX_ . 'employee` e'
            . '   ON e.id_employee = cm.id_employee'
            . ' WHERE cm.id_customer_thread = ' . (int) $idCustomerThread
            . '   AND cm.private = 0'
            . ' ORDER BY cm.date_add ASC'
        );

        // ---- Assemblage ligne par ligne ----
        $L = array();

        $L[] = 'Tu es un assistant pour le site ' . $shopName . '.';
        if ($shopContext !== '') {
            $L[] = $shopContext;
        }
        $L[] = "Il s'agit d'une demande de SAV (Service Après-Vente), discussion n°" . $idCustomerThread . '.';
        $L[] = "Aide-moi à rédiger une réponse professionnelle au client, OBLIGATOIREMENT dans sa langue.";
        $L[] = '';

        $L[] = '=== LANGUE DU CLIENT ===';
        $L[] = $langName;
        $L[] = '';

        $L[] = '=== INFORMATIONS CLIENT ===';
        if ($customer !== null) {
            $L[] = 'Nom : ' . $customer->firstname . ' ' . $customer->lastname;
            $L[] = 'Email : ' . $customer->email;
            if ($groupName !== '') {
                $L[] = 'Groupe client : ' . $groupName;
            }
        } else {
            $L[] = 'Email : ' . $thread->email;
            $L[] = 'Statut : Pas encore client';
        }

        if ($contactName !== '') {
            $L[] = 'Service / Département : ' . $contactName;
        }
        if ($countOrders > 0) {
            $L[] = 'Commandes passées : ' . $countOrders
                . ' – Montant total : ' . number_format($totalOrders, 2, ',', ' ') . ' €';
        }
        if ((int) $thread->id_order > 0) {
            $L[] = 'Commande liée au SAV : n°' . (int) $thread->id_order;
        }
        if ($productName !== '') {
            $L[] = 'Produit concerné : ' . $productName;
        }
        if ($employeeName !== '') {
            $L[] = 'Employé assigné : ' . $employeeName;
        }

        if (!empty($thread->comment)) {
            $L[] = '';
            $L[] = '=== COMMENTAIRE INTERNE ===';
            $L[] = strip_tags($thread->comment);
        }

        $L[] = '';
        $L[] = '=== HISTORIQUE DES ÉCHANGES ===';

        if (is_array($messages) && count($messages) > 0) {
            foreach ($messages as $i => $msg) {
                $date    = substr($msg['date_add'], 0, 16);
                $msgText = html_entity_decode(
                    trim(strip_tags((string) $msg['message'])),
                    ENT_QUOTES | ENT_HTML5,
                    'UTF-8'
                );

                if (!empty($msg['id_employee'])) {
                    $empName = trim($msg['efirst'] . ' ' . $msg['elast']);
                    $L[] = '--- Réponse CONSEILLER (' . $empName . ') – ' . $date . ' ---';
                } elseif ($i === 0) {
                    $L[] = '--- Message initial (CLIENT – ' . $date . ') ---';
                } else {
                    $L[] = '--- Message CLIENT – ' . $date . ' ---';
                }

                if ($msgText !== '') {
                    $L[] = $msgText;
                }
                $L[] = '';
            }
        } else {
            $L[] = '(Aucun message public disponible)';
            $L[] = '';
        }

        $L[] = '=== INSTRUCTIONS POUR LA RÉPONSE ===';
        $L[] = '- Rédige une réponse professionnelle, courtoise et rassurante.';
        $L[] = "- Réponds IMPÉRATIVEMENT dans la langue du client (voir « LANGUE DU CLIENT » ci-dessus).";
        $L[] = "- Si une commande ou un produit est mentionné, tiens-en compte dans ta réponse.";
        $L[] = "- Si un commentaire interne est présent, tiens-en compte discrètement (ne le cite pas mot pour mot).";
        $L[] = '- IMPORTANT : Base ta réponse sur des informations concrètes et factuelles ; effectue des recherches si nécessaire.';
        $L[] = "- Si tu n'as pas d'information fiable sur un point précis, dis-le clairement plutôt que d'inventer.";

        if ($customInstructions !== '') {
            $L[] = $customInstructions;
        }

        $L[] = "- Signe la réponse de manière générique (ex : « L'équipe " . $shopName . " »).";

        return implode("\n", $L);
    }
}
