#!/usr/bin/env bash
set -e

if [ ! -f /root/.first_run_complete ]; then
    echo "First run setup in progress..."
    # Install grunt globally
    sudo npm install -g grunt grunt-cli
    curl -sS https://starship.rs/install.sh | sh -s -- --yes
    
    # # clean up old files to avoid permission issues
    sudo rm /var/log/apache2/* || true
    sudo rm /var/run/apache2/* || true
    
    # # apply customizations for cometvisu
    NO_ENTRYPOINT_APACHE=true sudo -E /usr/local/bin/cometvisu-entrypoint > /root/init.log 2>&1
    # override healthcheck to always succeed
    echo "#!/bin/sh" > /usr/local/bin/healthcheck
    
    # change apache to listen on 8080 instead of 80 to avoid conflicts with host system
    sudo sed -i "s/^Listen 80$/Listen 8080/" /etc/apache2/ports.conf
    sudo sed -i "s/^<VirtualHost \*:80>$/<VirtualHost *:8080>/" /etc/apache2/sites-enabled/000-default.conf   

    # proxying to a https backend requires mod_ssl
    if [[ "$BACKEND_PROXY_TARGET" == https://* ]]; then
        # mod_ssl would listen on 443, which is not allowed in a rootless container
        sudo sed -i -E "s/^([[:space:]]*)Listen 443$/\1#Listen 443/" /etc/apache2/ports.conf
        echo "SSLProxyEngine On" | sudo tee /etc/apache2/conf-available/cv-proxy-ssl.conf > /dev/null
        sudo a2enmod ssl
        sudo a2enconf cv-proxy-ssl
    fi

    # Without this header browsers guess how long a file from their cache can be used and mix old and new files after a
    # compile. They still use their cache, but ask if the file has been changed. Existing headers (e.g. from PHP) are kept.
    sudo tee /etc/apache2/conf-available/cv-source-no-cache.conf > /dev/null <<'EOF'
<Directory /var/www/html/source>
    Header setifempty Cache-Control "no-cache"
</Directory>
EOF
    sudo a2enmod headers
    sudo a2enconf cv-source-no-cache

    sudo systemctl enable apache2

    # create symlinks for distrobox-host-exec to allow running docker and kde-open
    ln -sf /usr/bin/distrobox-host-exec /usr/local/bin/docker
    ln -sf /usr/bin/distrobox-host-exec /usr/local/bin/kde-open
    # install python dependencies
    sudo pip install -r /home/cv/utils/requirements.txt --break-system-packages
    cd /home/cv && npm run selenium

    # install composer manually, because php version is pinned in the container and composer might not be compatible with it
    curl -sS https://getcomposer.org/installer | php
    sudo mv composer.phar /usr/local/bin/composer

    touch /root/.first_run_complete
    echo "First run setup completed."
else
    echo "First run setup already completed. Skipping..."
fi