// SPDX-License-Identifier: GPL-3.0-or-later
#include "xml.h"

#include <cctype>
#include <sstream>

std::string XmlNode::attr(const std::string &key, const std::string &fallback) const
{
    for (auto const &kv : attrs) {
        if (kv.first == key) {
            return kv.second;
        }
    }
    return fallback;
}

void XmlNode::set_attr(const std::string &key, const std::string &value)
{
    for (auto &kv : attrs) {
        if (kv.first == key) {
            kv.second = value;
            return;
        }
    }
    attrs.emplace_back(key, value);
}

void XmlNode::unset_attr(const std::string &key)
{
    for (auto it = attrs.begin(); it != attrs.end(); ++it) {
        if (it->first == key) {
            attrs.erase(it);
            return;
        }
    }
}

bool XmlNode::has_attr(const std::string &key) const
{
    for (auto const &kv : attrs) {
        if (kv.first == key) {
            return true;
        }
    }
    return false;
}

std::string xml_escape(const std::string &value)
{
    std::string out;
    out.reserve(value.size());
    for (char c : value) {
        switch (c) {
            case '&': out += "&amp;"; break;
            case '<': out += "&lt;"; break;
            case '>': out += "&gt;"; break;
            case '"': out += "&quot;"; break;
            default: out += c; break;
        }
    }
    return out;
}

static std::string decode_entity(const std::string &ent)
{
    if (ent == "amp") return "&";
    if (ent == "lt") return "<";
    if (ent == "gt") return ">";
    if (ent == "quot") return "\"";
    if (ent == "apos") return "'";
    if (!ent.empty() && ent[0] == '#') {
        try {
            int code = 0;
            if (ent.size() > 1 && (ent[1] == 'x' || ent[1] == 'X')) {
                code = std::stoi(ent.substr(2), nullptr, 16);
            } else {
                code = std::stoi(ent.substr(1), nullptr, 10);
            }
            if (code > 0 && code < 128) {
                return std::string(1, static_cast<char>(code));
            }
            // Keep UTF-8 for common BMP values.
            if (code > 0 && code < 0x800) {
                std::string s;
                s.push_back(static_cast<char>(0xC0 | (code >> 6)));
                s.push_back(static_cast<char>(0x80 | (code & 0x3F)));
                return s;
            }
            if (code >= 0x800 && code < 0x10000) {
                std::string s;
                s.push_back(static_cast<char>(0xE0 | (code >> 12)));
                s.push_back(static_cast<char>(0x80 | ((code >> 6) & 0x3F)));
                s.push_back(static_cast<char>(0x80 | (code & 0x3F)));
                return s;
            }
        } catch (...) {
        }
    }
    return "&" + ent + ";";
}

static void skip_ws(const std::string &s, size_t &i)
{
    while (i < s.size() && std::isspace(static_cast<unsigned char>(s[i]))) {
        ++i;
    }
}

static bool parse_name(const std::string &s, size_t &i, std::string &name)
{
    if (i >= s.size()) return false;
    size_t start = i;
    while (i < s.size()) {
        unsigned char c = static_cast<unsigned char>(s[i]);
        if (std::isalnum(c) || c == ':' || c == '_' || c == '-' || c == '.') {
            ++i;
        } else {
            break;
        }
    }
    if (i == start) return false;
    name = s.substr(start, i - start);
    return true;
}

static bool parse_attr_value(const std::string &s, size_t &i, std::string &value, std::string &error)
{
    if (i >= s.size() || (s[i] != '"' && s[i] != '\'')) {
        error = "attribute value must be quoted";
        return false;
    }
    char quote = s[i++];
    value.clear();
    while (i < s.size() && s[i] != quote) {
        if (s[i] == '&') {
            size_t end = s.find(';', i + 1);
            if (end == std::string::npos) {
                error = "unterminated entity";
                return false;
            }
            value += decode_entity(s.substr(i + 1, end - i - 1));
            i = end + 1;
        } else {
            value += s[i++];
        }
    }
    if (i >= s.size()) {
        error = "unterminated attribute";
        return false;
    }
    ++i;
    return true;
}

static bool parse_node(const std::string &s, size_t &i, XmlNode &node, std::string &error);

static bool parse_children(const std::string &s, size_t &i, XmlNode &parent, const std::string &end_name, std::string &error)
{
    while (i < s.size()) {
        if (s[i] == '<') {
            if (i + 1 < s.size() && s[i + 1] == '/') {
                i += 2;
                std::string name;
                if (!parse_name(s, i, name)) {
                    error = "bad closing tag";
                    return false;
                }
                skip_ws(s, i);
                if (i >= s.size() || s[i] != '>') {
                    error = "unterminated closing tag";
                    return false;
                }
                ++i;
                if (name != end_name) {
                    error = "mismatched closing tag </" + name + ">, expected </" + end_name + ">";
                    return false;
                }
                return true;
            }
            XmlNode child;
            if (!parse_node(s, i, child, error)) {
                return false;
            }
            parent.children.push_back(std::move(child));
        } else {
            std::string text;
            while (i < s.size() && s[i] != '<') {
                if (s[i] == '&') {
                    size_t end = s.find(';', i + 1);
                    if (end == std::string::npos) {
                        error = "unterminated entity in text";
                        return false;
                    }
                    text += decode_entity(s.substr(i + 1, end - i - 1));
                    i = end + 1;
                } else {
                    text += s[i++];
                }
            }
            if (!text.empty()) {
                XmlNode t;
                t.is_text = true;
                t.text = text;
                parent.children.push_back(std::move(t));
                if (parent.text.empty()) {
                    parent.text = text;
                } else {
                    parent.text += text;
                }
            }
        }
    }
    if (!end_name.empty()) {
        error = "unclosed element <" + end_name + ">";
        return false;
    }
    return true;
}

static bool parse_node(const std::string &s, size_t &i, XmlNode &node, std::string &error)
{
    if (i >= s.size() || s[i] != '<') {
        error = "expected <";
        return false;
    }
    ++i;
    if (i + 2 < s.size() && s.compare(i, 3, "!--") == 0) {
        size_t end = s.find("-->", i + 3);
        if (end == std::string::npos) {
            error = "unterminated comment";
            return false;
        }
        node.is_comment = true;
        node.text = s.substr(i + 3, end - (i + 3));
        i = end + 3;
        return true;
    }
    if (i < s.size() && (s[i] == '?' || s[i] == '!')) {
        // Skip XML declaration, doctype, and other markup declarations.
        size_t end = s.find('>', i);
        if (end == std::string::npos) {
            error = "unterminated declaration";
            return false;
        }
        node.is_comment = true;
        node.text = s.substr(i, end - i);
        i = end + 1;
        return true;
    }
    if (!parse_name(s, i, node.name)) {
        error = "expected element name";
        return false;
    }
    while (i < s.size()) {
        skip_ws(s, i);
        if (i >= s.size()) break;
        if (s[i] == '/') {
            ++i;
            skip_ws(s, i);
            if (i >= s.size() || s[i] != '>') {
                error = "bad self-closing tag";
                return false;
            }
            ++i;
            return true;
        }
        if (s[i] == '>') {
            ++i;
            return parse_children(s, i, node, node.name, error);
        }
        std::string key, value;
        if (!parse_name(s, i, key)) {
            error = "expected attribute name";
            return false;
        }
        skip_ws(s, i);
        if (i < s.size() && s[i] == '=') {
            ++i;
            skip_ws(s, i);
            if (!parse_attr_value(s, i, value, error)) {
                return false;
            }
        }
        node.attrs.emplace_back(key, value);
    }
    error = "unterminated start tag";
    return false;
}

bool xml_parse(const std::string &input, XmlNode &out, std::string &error)
{
    size_t i = 0;
    XmlNode dummy;
    dummy.name = "#document";
    if (!parse_children(input, i, dummy, "", error)) {
        return false;
    }
    for (auto &child : dummy.children) {
        if (!child.is_comment && !child.is_text && !child.name.empty()) {
            out = std::move(child);
            return true;
        }
    }
    error = "no root element";
    return false;
}

static void serialize_into(const XmlNode &node, std::ostringstream &os, int indent, bool pretty)
{
    if (node.is_comment) {
        if (pretty) os << std::string(indent, ' ');
        if (!node.text.empty() && (node.text[0] == '?' || node.text[0] == '!')) {
            os << "<" << node.text << ">";
        } else {
            os << "<!--" << node.text << "-->";
        }
        if (pretty) os << "\n";
        return;
    }
    if (node.is_text) {
        os << xml_escape(node.text);
        return;
    }
    if (pretty) os << std::string(indent, ' ');
    os << "<" << node.name;
    for (auto const &kv : node.attrs) {
        os << " " << kv.first << "=\"" << xml_escape(kv.second) << "\"";
    }
    bool has_element_children = false;
    bool has_text = false;
    for (auto const &c : node.children) {
        if (c.is_text) has_text = true;
        else has_element_children = true;
    }
    if (node.children.empty() && node.text.empty()) {
        os << " />";
        if (pretty) os << "\n";
        return;
    }
    os << ">";
    if (has_element_children && pretty && !has_text) os << "\n";
    if (!node.children.empty()) {
        for (auto const &c : node.children) {
            serialize_into(c, os, indent + 2, pretty && !has_text);
        }
    } else {
        os << xml_escape(node.text);
    }
    if (has_element_children && pretty && !has_text) os << std::string(indent, ' ');
    os << "</" << node.name << ">";
    if (pretty) os << "\n";
}

std::string xml_serialize(const XmlNode &node, int indent)
{
    std::ostringstream os;
    serialize_into(node, os, indent, true);
    return os.str();
}

std::string xml_serialize_document(const XmlNode &root)
{
    std::ostringstream os;
    os << "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"no\"?>\n";
    serialize_into(root, os, 0, true);
    return os.str();
}
