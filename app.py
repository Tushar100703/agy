from flask import Flask, jsonify, render_template, request
import requests
import xml.etree.ElementTree as ET
from bs4 import BeautifulSoup
import os
import json
from datetime import datetime, timezone
import re

app = Flask(__name__)

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"
CACHE_FILE = "release_notes_cache.json"
CACHE_DURATION_SECS = 3600  # 1 hour cache

def get_text_from_html(html_content):
    """Converts HTML to clean plain text for Tweet preview."""
    if not html_content:
        return ""
    soup = BeautifulSoup(html_content, 'html.parser')
    
    # Replace links with text + URL
    for a in soup.find_all('a'):
        href = a.get('href')
        text = a.get_text()
        if href and href.startswith('http'):
            a.replace_with(f"{text} ({href})")
        else:
            a.replace_with(text)
            
    # Get text and clean spacing
    text = soup.get_text()
    # Normalize spaces and newlines
    text = re.sub(r'\s+', ' ', text).strip()
    return text

def parse_xml_feed(xml_data):
    """Parses the Atom XML feed and splits entries into individual release notes."""
    try:
        root = ET.fromstring(xml_data)
    except ET.ParseError as e:
        print(f"XML Parse Error: {e}")
        return []

    # Namespace dictionary for Atom
    ns = {'atom': 'http://www.w3.org/2005/Atom'}
    updates = []

    # Iterate over entries (which represent days)
    for entry in root.findall('atom:entry', ns):
        date_title = entry.find('atom:title', ns)
        date_str = date_title.text.strip() if date_title is not None else "Unknown Date"
        
        updated_el = entry.find('atom:updated', ns)
        updated_iso = updated_el.text.strip() if updated_el is not None else ""
        
        # Atom link elements use attributes (e.g. <link href="..."/>)
        link_el = entry.find('atom:link', ns)
        link_href = link_el.attrib.get('href', '').strip() if link_el is not None else ""
        
        content_el = entry.find('atom:content', ns)
        if content_el is None or not content_el.text:
            continue
            
        content_html = content_el.text.strip()
        soup = BeautifulSoup(content_html, 'html.parser')
        
        # If the content doesn't have <h3> headers, treat the entire content as one update
        h3_headers = soup.find_all('h3')
        if not h3_headers:
            clean_text = get_text_from_html(content_html)
            updates.append({
                'date': date_str,
                'updated_iso': updated_iso,
                'link': link_href,
                'type': 'Update',
                'html': content_html,
                'plain_text': clean_text
            })
        else:
            # Group content by h3 headers.
            # We can traverse the child nodes of the HTML body
            current_type = None
            current_elements = []
            
            # Use soup.contents or find the body of elements
            for child in soup.contents:
                if child.name == 'h3':
                    # Save previous group if it exists
                    if current_type and current_elements:
                        group_html = "".join(str(e) for e in current_elements).strip()
                        if group_html:
                            updates.append({
                                'date': date_str,
                                'updated_iso': updated_iso,
                                'link': link_href,
                                'type': current_type,
                                'html': group_html,
                                'plain_text': get_text_from_html(group_html)
                            })
                    current_type = child.get_text().strip()
                    current_elements = []
                else:
                    current_elements.append(child)
            
            # Save the final group
            if current_type and current_elements:
                group_html = "".join(str(e) for e in current_elements).strip()
                if group_html:
                    updates.append({
                        'date': date_str,
                        'updated_iso': updated_iso,
                        'link': link_href,
                        'type': current_type,
                        'html': group_html,
                        'plain_text': get_text_from_html(group_html)
                    })
                    
    return updates

def fetch_and_cache_feed(force_refresh=False):
    """Fetches the RSS feed and caches the parsed result."""
    now = datetime.now(timezone.utc).timestamp()
    
    # Check if cache is valid and not expired
    if not force_refresh and os.path.exists(CACHE_FILE):
        try:
            with open(CACHE_FILE, 'r', encoding='utf-8') as f:
                cache_data = json.load(f)
            cache_time = cache_data.get('timestamp', 0)
            if now - cache_time < CACHE_DURATION_SECS:
                print("Serving from cache.")
                return cache_data.get('updates', []), cache_data.get('last_fetched', '')
        except Exception as e:
            print(f"Error reading cache: {e}")
            # Proceed to fetch if cache read fails
            
    print("Fetching fresh feed from BigQuery RSS...")
    try:
        headers = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
        }
        response = requests.get(FEED_URL, headers=headers, timeout=15)
        response.raise_for_status()
        
        # Parse XML and extract notes
        updates = parse_xml_feed(response.content)
        
        # Write to cache
        last_fetched = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
        cache_data = {
            'timestamp': now,
            'last_fetched': last_fetched,
            'updates': updates
        }
        with open(CACHE_FILE, 'w', encoding='utf-8') as f:
            json.dump(cache_data, f, ensure_ascii=False, indent=2)
            
        return updates, last_fetched
    except Exception as e:
        print(f"Error fetching feed: {e}")
        # Try loading stale cache if we fail to fetch
        if os.path.exists(CACHE_FILE):
            try:
                with open(CACHE_FILE, 'r', encoding='utf-8') as f:
                    cache_data = json.load(f)
                return cache_data.get('updates', []), cache_data.get('last_fetched', '') + " (offline/stale)"
            except:
                pass
        raise e

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/release-notes')
def api_release_notes():
    force_refresh = request.args.get('refresh', 'false').lower() == 'true'
    try:
        updates, last_fetched = fetch_and_cache_feed(force_refresh=force_refresh)
        return jsonify({
            'status': 'success',
            'last_fetched': last_fetched,
            'updates': updates
        })
    except Exception as e:
        return jsonify({
            'status': 'error',
            'message': str(e)
        }), 500

if __name__ == '__main__':
    # Run the server on port 5000
    app.run(host='127.0.0.1', port=5000, debug=True)
