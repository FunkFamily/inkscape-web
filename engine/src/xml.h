// SPDX-License-Identifier: GPL-3.0-or-later
#pragma once

#include <string>
#include <utility>
#include <vector>

struct XmlNode {
    std::string name;
    std::vector<std::pair<std::string, std::string>> attrs;
    std::string text;
    std::vector<XmlNode> children;
    bool is_text = false;
    bool is_comment = false;

    std::string attr(const std::string &key, const std::string &fallback = "") const;
    void set_attr(const std::string &key, const std::string &value);
    void unset_attr(const std::string &key);
    bool has_attr(const std::string &key) const;
};

bool xml_parse(const std::string &input, XmlNode &out, std::string &error);
std::string xml_escape(const std::string &value);
std::string xml_serialize(const XmlNode &node, int indent = 0);
std::string xml_serialize_document(const XmlNode &root);
